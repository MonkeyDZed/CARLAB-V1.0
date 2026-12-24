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
 * - mécanicien : commissions − versements (le mécanicien ne paie pas l'apprenti)
 * - apprenti : salaire acquis − versements (payé à 100 % par l'atelier)
 * Un reste négatif = la personne a reçu plus que dû (avance).
 */
export function due(s: AppState, k: "mechId" | "apprId", id: string): number {
  if (k === "mechId") {
    const commissions = s.orders
      .filter((o) => o.mechId === id && isPaidLike(o))
      .reduce((a, o) => a + comm(o), 0);
    return commissions - paidTo(s, "mechId", id);
  }
  return wage(s, id) - paidTo(s, "apprId", id);
}
