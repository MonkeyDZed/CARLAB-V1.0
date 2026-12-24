import { ordDate } from "./cash";
import {
  acquired,
  advancesPaid,
  comm,
  imputedTo,
  isAdvance,
  isPaidLike,
  soldeNet,
  versementsPaid,
  type PersonKey,
} from "./commission";
import type { AppState } from "./types";

export type LedgerKind = "commission" | "salaire" | "versement" | "acompte" | "imputation";

export interface LedgerEntry {
  id: string;
  date: string;
  kind: LedgerKind;
  label: string;
  detail: string;
  /** Crédit (commission / salaire acquis). */
  credit: number;
  /** Débit caisse (versement / acompte). */
  debit: number;
  /** Imputation comptable (hors caisse). */
  imputation: number;
  /** Solde net courant après cette ligne (= crédits − débits). */
  solde: number;
}

export interface LedgerData {
  entries: LedgerEntry[];
  acquis: number;
  versements: number;
  acomptes: number;
  imputations: number;
  /** Reste dû au titre des commissions/salaires (acquis − versements − imputations). */
  payable: number;
  /** Avance en cours non encore imputée (acomptes − imputations). */
  avance: number;
  /** Solde net = payable − avance = acquis − versements − acomptes. */
  soldeNet: number;
}

interface RawEntry {
  seq: number;
  order: number;
  id: string;
  date: string;
  kind: LedgerKind;
  label: string;
  detail: string;
  credit: number;
  debit: number;
  imputation: number;
}

const ORDER: Record<LedgerKind, number> = {
  commission: 0,
  salaire: 0,
  acompte: 1,
  imputation: 2,
  versement: 3,
};

/**
 * Relevé de compte d'un mécanicien ou d'un apprenti : commissions/salaires (+),
 * acomptes et versements (− caisse), imputations d'acompte (hors caisse), solde courant.
 */
export function ledgerData(s: AppState, k: PersonKey, id: string): LedgerData {
  const raw: RawEntry[] = [];
  let seq = 0;

  const orderDetail = (orderId: string): string => {
    const o = s.orders.find((x) => x.id === orderId);
    if (!o) return "";
    return [o.vehicle, o.plate, o.client].filter(Boolean).join(" · ");
  };

  if (k === "mechId") {
    for (const o of s.orders) {
      if (o.mechId !== id || !isPaidLike(o)) continue;
      raw.push({
        seq: seq++,
        order: ORDER.commission,
        id: "comm-" + o.id,
        date: ordDate(o),
        kind: "commission",
        label: "Commission",
        detail: [o.vehicle, o.plate].filter(Boolean).join(" · ") || o.client || "",
        credit: comm(o),
        debit: 0,
        imputation: 0,
      });
    }
  } else {
    for (const d of s.days) {
      if (d.apprId !== id) continue;
      raw.push({
        seq: seq++,
        order: ORDER.salaire,
        id: "day-" + d.id,
        date: d.date,
        kind: "salaire",
        label: "Journée pointée",
        detail: "",
        credit: d.rate,
        debit: 0,
        imputation: 0,
      });
    }
  }

  for (const p of s.payouts) {
    if (p[k] !== id) continue;
    const advance = isAdvance(p);
    raw.push({
      seq: seq++,
      order: advance ? ORDER.acompte : ORDER.versement,
      id: "pay-" + p.id,
      date: p.date,
      kind: advance ? "acompte" : "versement",
      label: advance ? "Acompte" : "Versement",
      detail: p.note || "",
      credit: 0,
      debit: p.amount,
      imputation: 0,
    });
  }

  for (const i of s.imputations) {
    if (i[k] !== id) continue;
    raw.push({
      seq: seq++,
      order: ORDER.imputation,
      id: "imp-" + i.id,
      date: i.date,
      kind: "imputation",
      label: "Imputation sur acompte",
      detail: i.orderId ? orderDetail(i.orderId) : "",
      credit: 0,
      debit: 0,
      imputation: i.amount,
    });
  }

  raw.sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order || a.seq - b.seq);

  let running = 0;
  const entries: LedgerEntry[] = raw.map((r) => {
    running += r.credit - r.debit;
    return {
      id: r.id,
      date: r.date,
      kind: r.kind,
      label: r.label,
      detail: r.detail,
      credit: r.credit,
      debit: r.debit,
      imputation: r.imputation,
      solde: running,
    };
  });

  const acquisitions = acquired(s, k, id);
  const vers = versementsPaid(s, k, id);
  const av = advancesPaid(s, k, id);
  const imp = imputedTo(s, k, id);

  return {
    entries,
    acquis: acquisitions,
    versements: vers,
    acomptes: av,
    imputations: imp,
    payable: acquisitions - vers - imp,
    avance: Math.max(0, av - imp),
    soldeNet: soldeNet(s, k, id),
  };
}
