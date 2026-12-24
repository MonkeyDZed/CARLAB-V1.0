import { cashKPIs, ordDate } from "./cash";
import { avanceRestante, due, isPaidLike } from "./commission";
import { shiftDate } from "./dates";
import type { AppState, Order } from "./types";

export interface DashboardData {
  todayISO: string;
  monthKey: string;
  /** Encaissé aujourd'hui (ordres payés + acomptes du jour). */
  encaisseToday: number;
  nbEncaissementsToday: number;
  /** CA facturé sur le mois courant (date de l'ordre). */
  caMonth: number;
  nbOrdresMonth: number;
  /** Reste atelier du mois : enc − commissions − salaires. */
  resteAtelierMonth: number;
  /** Trésorerie disponible du mois : encaissé − versements − acomptes. */
  tresorerieDispoMonth: number;
  /** Encaissé sur le mois courant. */
  encaisseMonth: number;
  /** Reste à encaisser sur tous les ordres non soldés. */
  aEncaisser: number;
  nbNonSoldes: number;
  /** Ordres En cours ou Terminé. */
  enCours: number;
  /** Total dû aux mécaniciens (soldes positifs uniquement). */
  duMecanos: number;
  /** Total dû aux apprentis (soldes positifs uniquement). */
  duApprentis: number;
  /** Acomptes en cours (non encore imputés) des mécaniciens. */
  avancesMecanos: number;
  /** Acomptes en cours (non encore imputés) des apprentis. */
  avancesApprentis: number;
  /** Total des acomptes restant à récupérer. */
  avancesTotal: number;
  /** 5 derniers ordres (date desc, plus récent ajout d'abord à date égale). */
  derniers: Order[];
  /** 5 ordres non soldés les plus anciens, à relancer en priorité. */
  aRelancer: Order[];
  /** Nombre d'ordres non soldés de plus de 7 jours. */
  impayesAnciens: number;
}

/** Reste à encaisser sur un ordre (jamais négatif). */
export const resteDu = (o: Order): number => Math.max(0, (o.price || 0) - (o.amountPaid || 0));

/** Agrégats du tableau de bord (fonction pure, date injectée pour les tests). */
export function dashboardData(s: AppState, todayISO: string): DashboardData {
  const monthKey = todayISO.slice(0, 7);

  const paidToday = s.orders.filter((o) => isPaidLike(o) && ordDate(o) === todayISO);
  const encaisseToday = paidToday.reduce(
    (a, o) => a + (o.status === "Payé" ? o.price || 0 : o.amountPaid || 0),
    0
  );

  const monthOrders = s.orders.filter((o) => String(o.date || "").startsWith(monthKey));
  const caMonth = monthOrders.reduce((a, o) => a + (o.price || 0), 0);
  const monthK = cashKPIs(s, { period: "month" }, todayISO);

  const nonSoldes = s.orders.filter((o) => o.status !== "Payé" && resteDu(o) > 0);
  const aEncaisser = nonSoldes.reduce((a, o) => a + resteDu(o), 0);
  const enCours = s.orders.filter((o) => o.status === "En cours" || o.status === "Terminé").length;

  const duMecanos = s.mechanics.reduce((a, m) => a + Math.max(0, due(s, "mechId", m.id)), 0);
  const duApprentis = s.apprentices.reduce((a, p) => a + Math.max(0, due(s, "apprId", p.id)), 0);
  const avancesMecanos = s.mechanics.reduce((a, m) => a + avanceRestante(s, "mechId", m.id), 0);
  const avancesApprentis = s.apprentices.reduce((a, p) => a + avanceRestante(s, "apprId", p.id), 0);

  const derniers = s.orders
    .map((o, i) => ({ o, i }))
    .sort((a, b) => String(b.o.date || "").localeCompare(String(a.o.date || "")) || b.i - a.i)
    .slice(0, 5)
    .map((x) => x.o);

  const cutoff = shiftDate(todayISO, -7);
  const impayesAnciens = nonSoldes.filter((o) => String(o.date || "") < cutoff).length;
  const aRelancer = nonSoldes
    .slice()
    .sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")))
    .slice(0, 5);

  return {
    todayISO,
    monthKey,
    encaisseToday,
    nbEncaissementsToday: paidToday.length,
    caMonth,
    nbOrdresMonth: monthOrders.length,
    resteAtelierMonth: monthK.resteAtelier,
    tresorerieDispoMonth: monthK.tresorerieDispo,
    encaisseMonth: monthK.enc,
    aEncaisser,
    nbNonSoldes: nonSoldes.length,
    enCours,
    duMecanos,
    duApprentis,
    avancesMecanos,
    avancesApprentis,
    avancesTotal: avancesMecanos + avancesApprentis,
    derniers,
    aRelancer,
    impayesAnciens,
  };
}
