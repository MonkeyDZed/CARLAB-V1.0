import { ordDate } from "./cash";
import { imputedTo, due, acquired, avanceRestante, versementsPaid } from "./commission";
import type { AppState } from "./types";

/** Évolution quotidienne du mois : CA facturé (date de l'ordre) vs encaissé. */
export function dailyData(s: AppState, monthKey: string, todayISO: string) {
  const [y, m] = monthKey.split("-").map(Number);
  const labels: string[] = [];
  const facture: (number | null)[] = [];
  const encaisse: (number | null)[] = [];
  const daysInMonth = new Date(y, m, 0).getDate();
  const todayD = todayISO.slice(0, 7) === monthKey ? Number(todayISO.slice(8, 10)) : daysInMonth + 1;
  for (let d = 1; d <= daysInMonth; d++) {
    const key = monthKey + "-" + String(d).padStart(2, "0");
    labels.push(String(d));
    if (d > todayD) {
      facture.push(null);
      encaisse.push(null);
      continue;
    }
    let f = 0;
    let e = 0;
    s.orders.forEach((o) => {
      if (String(o.date || "") === key) f += o.price || 0;
      if (String(ordDate(o) || "") === key) e += o.status === "Payé" ? o.price || 0 : o.amountPaid || 0;
    });
    facture.push(f);
    encaisse.push(e);
  }
  return { labels, facture, encaisse };
}

/** Ce qui a été versé / imputé vs reste à payer, par mécanicien (+ avances en cours). */
export function commissionsData(s: AppState) {
  const labels = s.mechanics.map((m) => m.name);
  const acquis = s.mechanics.map((m) => acquired(s, "mechId", m.id));
  const versee = s.mechanics.map((m) => versementsPaid(s, "mechId", m.id));
  const imputee = s.mechanics.map((m) => imputedTo(s, "mechId", m.id));
  const reste = s.mechanics.map((m) => Math.max(0, due(s, "mechId", m.id)));
  const acompte = s.mechanics.map((m) => avanceRestante(s, "mechId", m.id));
  return { labels, acquis, versee, imputee, reste, acompte };
}

/** CA généré, marge (CA − commission théorique) et nombre d'ordres par mécanicien. */
export function productivityData(s: AppState) {
  const labels = s.mechanics.map((m) => m.name);
  const ca = s.mechanics.map((m) => s.orders.filter((o) => o.mechId === m.id).reduce((a, o) => a + (o.price || 0), 0));
  const comm = s.mechanics.map((m) =>
    s.orders.filter((o) => o.mechId === m.id).reduce((a, o) => a + (o.price || 0) * (o.rate || 0) / 100, 0)
  );
  const nb = s.mechanics.map((m) => s.orders.filter((o) => o.mechId === m.id).length);
  const marge = ca.map((v, i) => v - comm[i]);
  return { labels, ca, marge, nb };
}

/** Top 10 clients par CA + fidélité (récurrents ≥ 2 ordres vs ponctuels). */
export function clientsData(s: AppState) {
  const tot: Record<string, number> = {};
  const cnt: Record<string, number> = {};
  s.orders.forEach((o) => {
    const n = (o.client || "").trim();
    if (!n) return;
    tot[n] = (tot[n] || 0) + (o.price || 0);
    cnt[n] = (cnt[n] || 0) + 1;
  });
  const top = Object.entries(tot).sort((a, b) => b[1] - a[1]).slice(0, 10);
  let recurrent = 0;
  let ponctuel = 0;
  Object.values(cnt).forEach((c) => {
    if (c >= 2) recurrent++;
    else ponctuel++;
  });
  return { labels: top.map((e) => e[0]), ca: top.map((e) => e[1]), recurrent, ponctuel };
}
