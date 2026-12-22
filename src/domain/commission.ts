import type { AppState, Order } from "./types";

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

/** Somme des parts apprentis déjà déduites des commissions d'un mécanicien. */
export const mpart = (s: AppState, mechId: string): number =>
  s.days.filter((d) => d.mechId === mechId).reduce((a, d) => a + (d.mechPart || 0), 0);

/** Nombre de jours pointés d'un apprenti. */
export const nDays = (s: AppState, apprId: string): number =>
  s.days.filter((d) => d.apprId === apprId).length;

/** Salaire acquis d'un apprenti (somme des tarifs journaliers). */
export const wage = (s: AppState, apprId: string): number =>
  s.days.filter((d) => d.apprId === apprId).reduce((a, d) => a + d.rate, 0);

/** Total déjà versé à une personne (primes, acomptes, soldes…). */
export const paidTo = (s: AppState, k: "mechId" | "apprId", id: string): number =>
  s.payouts.filter((p) => p[k] === id).reduce((a, p) => a + p.amount, 0);

/**
 * Ce qu'on doit à une personne :
 * - mécanicien : commissions − parts apprentis − versements
 * - apprenti : salaire acquis − versements
 * Un reste négatif = la personne doit la différence.
 */
export function due(s: AppState, k: "mechId" | "apprId", id: string): number {
  if (k === "mechId") {
    const commissions = s.orders
      .filter((o) => o.mechId === id && isPaidLike(o))
      .reduce((a, o) => a + comm(o), 0);
    return commissions - mpart(s, id) - paidTo(s, "mechId", id);
  }
  return wage(s, id) - paidTo(s, "apprId", id);
}
