import type { AppState, Order, OrderStatus, Payout } from "./types";

export type PersonKey = "mechId" | "apprId";

/** Un ordre est « payant » s'il est Payé ou Partiellement payé. */
export const isPaidLike = (o: Order): boolean =>
  o.status === "Payé" || o.status === "Partiellement payé";

/**
 * Commission d'un ordre :
 * - Payé : prix × taux
 * - Partiellement payé : montant déjà encaissé × taux
 * - Sinon : 0
 */
export function comm(o: Order): number {
  if (o.status === "Payé") return ((o.price || 0) * (o.rate || 0)) / 100;
  if (o.status === "Partiellement payé") return ((o.amountPaid || 0) * (o.rate || 0)) / 100;
  return 0;
}

/**
 * Commission supplémentaire acquise par un paiement client (pour l'imputation d'acompte).
 * `order` doit porter le prix total (y compris s'il vient d'être saisi dans la modale).
 */
export function commissionDelta(order: Order, oldStatus: OrderStatus | null, added: number): number {
  const price = order.price || 0;
  const rate = order.rate || 0;
  if (rate <= 0) return 0;
  const before =
    oldStatus === "Payé"
      ? (price * rate) / 100
      : oldStatus === "Partiellement payé"
        ? ((order.amountPaid || 0) * rate) / 100
        : 0;
  if (!(added > 0)) return 0;
  const newPaid = Math.min(price, (order.amountPaid || 0) + added);
  const after = ((newPaid >= price && price > 0 ? price : newPaid) * rate) / 100;
  return Math.max(0, after - before);
}

/** Nombre de jours pointés d'un apprenti. */
export const nDays = (s: AppState, apprId: string): number =>
  s.days.filter((d) => d.apprId === apprId).length;

/** Salaire acquis d'un apprenti (somme des tarifs journaliers). */
export const wage = (s: AppState, apprId: string): number =>
  s.days.filter((d) => d.apprId === apprId).reduce((a, d) => a + d.rate, 0);

/** Versement de type acompte (avance sur commissions/salaire) ? */
export const isAdvance = (p: Payout): boolean => p.kind === "acompte";

/** Total déjà sorti de la caisse pour une personne (versements + acomptes). */
export const paidTo = (s: AppState, k: PersonKey, id: string): number =>
  s.payouts.filter((p) => p[k] === id).reduce((a, p) => a + p.amount, 0);

/** Versements de règlement (hors acomptes). */
export const versementsPaid = (s: AppState, k: PersonKey, id: string): number =>
  s.payouts.filter((p) => p[k] === id && !isAdvance(p)).reduce((a, p) => a + p.amount, 0);

/** Acomptes (avances) versés. */
export const advancesPaid = (s: AppState, k: PersonKey, id: string): number =>
  s.payouts.filter((p) => p[k] === id && isAdvance(p)).reduce((a, p) => a + p.amount, 0);

/** Montant des imputations d'acompte déjà passées pour une personne. */
export const imputedTo = (s: AppState, k: PersonKey, id: string): number =>
  s.imputations.filter((i) => i[k] === id).reduce((a, i) => a + i.amount, 0);

/** Ce qui est acquis à la personne : commissions (mécanicien) ou salaires (apprenti). */
export const acquired = (s: AppState, k: PersonKey, id: string): number => {
  if (k === "mechId") {
    return s.orders.filter((o) => o.mechId === id && isPaidLike(o)).reduce((a, o) => a + comm(o), 0);
  }
  return wage(s, id);
};

/** Avance restant à récupérer (acomptes − imputations, jamais négative). */
export const avanceRestante = (s: AppState, k: PersonKey, id: string): number =>
  Math.max(0, advancesPaid(s, k, id) - imputedTo(s, k, id));

/**
 * Ce qu'on doit encore à une personne au titre des commissions/salaires :
 * acquis − versements (hors acomptes) − imputations d'acompte.
 * Les acomptes ne sont pas déduits automatiquement : ils restent suivis dans `avanceRestante`.
 * Un reste négatif = trop-perçu (versements supérieurs à ce qui est acquis).
 */
export function due(s: AppState, k: PersonKey, id: string): number {
  return acquired(s, k, id) - versementsPaid(s, k, id) - imputedTo(s, k, id);
}

/**
 * Solde net économique : commissions/salaires acquis − tous les mouvements de caisse
 * (versements et acomptes). Les imputations ne changent pas ce solde (écriture interne).
 */
export const soldeNet = (s: AppState, k: PersonKey, id: string): number =>
  acquired(s, k, id) - paidTo(s, k, id);
