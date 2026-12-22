import { comm, isPaidLike } from "./commission";
import { yesterday } from "./dates";
import type { AppState, Order } from "./types";

/** Date « comptable » d'un ordre : date d'encaissement si payé/partiel, sinon date de l'ordre. */
export const ordDate = (o: Order): string => (isPaidLike(o) ? o.paidDate || o.date : o.date);

export interface PeriodFilter {
  period?: "today" | "yesterday" | "month" | "all";
  from?: string;
  to?: string;
}

/** Filtre de période de l'onglet Trésorerie/Historique (comportement identique à l'app HTML). */
export function inRange(date: string, f: PeriodFilter, todayISO: string): boolean {
  if (f.period === "today") return date === todayISO;
  if (f.period === "yesterday") return date === yesterday(todayISO);
  if (f.period === "month") return date.startsWith(todayISO.slice(0, 7));
  if (f.from && date < f.from) return false;
  if (f.to && date > f.to) return false;
  return true;
}

export interface CashKPIs {
  /** Encaissé (ordres payés + acomptes des partiels). */
  enc: number;
  /** Commissions mécaniciens acquises. */
  cm: number;
  /** Reste à encaisser (ordres non soldés). */
  pend: number;
  /** Salaires apprentis. */
  sal: number;
  /** Part des apprentis payée par les mécaniciens. */
  mp: number;
  /** Versements enregistrés sur la période. */
  payouts: number;
  /** Reste pour l'atelier (formule actuelle du code : enc − cm + mp − sal). */
  resteAtelier: number;
}

/** KPI Trésorerie, portés à l'identique depuis vCash() du HTML. */
export function cashKPIs(s: AppState, f: PeriodFilter, todayISO: string): CashKPIs {
  const inR = (d: string) => inRange(d, f, todayISO);
  const paid = s.orders.filter((o) => o.status === "Payé" && inR(ordDate(o)));
  const partial = s.orders.filter((o) => o.status === "Partiellement payé" && inR(ordDate(o)));
  const enc =
    paid.reduce((a, o) => a + (o.price || 0), 0) +
    partial.reduce((a, o) => a + (o.amountPaid || 0), 0);
  const cm = paid.reduce((a, o) => a + comm(o), 0) + partial.reduce((a, o) => a + comm(o), 0);
  const pend = s.orders
    .filter((o) => o.status !== "Payé" && inR(ordDate(o)))
    .reduce((a, o) => a + (o.price - (o.amountPaid || 0)), 0);
  const sal = s.days.filter((d) => inR(d.date)).reduce((a, d) => a + d.rate, 0);
  const mp = s.days.filter((d) => inR(d.date)).reduce((a, d) => a + (d.mechPart || 0), 0);
  const payouts = s.payouts.filter((p) => inR(p.date)).reduce((a, p) => a + p.amount, 0);
  return { enc, cm, pend, sal, mp, payouts, resteAtelier: enc - cm + mp - sal };
}
