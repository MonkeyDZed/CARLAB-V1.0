import { describe, expect, it } from "vitest";
import { cashKPIs, inRange, ordDate } from "../src/domain/cash";
import { emptyState, type Day, type Order, type Payout } from "../src/domain/types";

const TODAY = "2026-12-21";

const order = (over: Partial<Order> = {}): Order => ({
  id: "o1",
  date: "2026-12-01",
  plate: "",
  vehicle: "",
  client: "",
  type: "",
  price: 20000,
  mechId: "m1",
  rate: 35,
  status: "Payé",
  amountPaid: 20000,
  ...over,
});

const day = (over: Partial<Day> = {}): Day => ({
  id: "d1",
  apprId: "a1",
  date: "2026-12-01",
  rate: 1200,
  mechId: "m1",
  mechPart: 600,
  ...over,
});

const payout = (over: Partial<Payout> = {}): Payout => ({
  id: "p1",
  amount: 1000,
  date: "2026-12-01",
  note: "",
  ...over,
});

describe("cashKPIs()", () => {
  it("exemple AGENTS.md : ordre 20 000 DA, mécanicien 35 %, apprenti 1 200 DA → reste atelier 12 400 DA", () => {
    const s = emptyState();
    s.orders = [order()];
    s.days = [day()];
    const k = cashKPIs(s, {}, TODAY);
    expect(k.enc).toBe(20000);
    expect(k.cm).toBe(7000);
    expect(k.mp).toBe(600);
    expect(k.sal).toBe(1200);
    expect(k.resteAtelier).toBe(12400);
  });

  it("acompte d'un ordre partiel : encaissé et commission au prorata", () => {
    const s = emptyState();
    s.orders = [order({ status: "Partiellement payé", price: 20000, amountPaid: 8000 })];
    const k = cashKPIs(s, {}, TODAY);
    expect(k.enc).toBe(8000);
    expect(k.cm).toBe(2800);
    expect(k.pend).toBe(12000);
  });

  it("reste à encaisser : ordres non soldés (En cours, Terminé, partiels)", () => {
    const s = emptyState();
    s.orders = [
      order({ id: "o1", status: "En cours", price: 5000, amountPaid: 0 }),
      order({ id: "o2", status: "Terminé", price: 3000, amountPaid: 0 }),
      order({ id: "o3", status: "Partiellement payé", price: 20000, amountPaid: 8000 }),
    ];
    expect(cashKPIs(s, {}, TODAY).pend).toBe(5000 + 3000 + 12000);
  });

  it("les versements (payouts) sont comptés mais PAS déduits du reste atelier (comportement actuel du code)", () => {
    const s = emptyState();
    s.orders = [order()];
    s.days = [day()];
    s.payouts = [payout({ amount: 1000 })];
    const k = cashKPIs(s, {}, TODAY);
    expect(k.payouts).toBe(1000);
    expect(k.resteAtelier).toBe(12400); // enc − cm + mp − sal, comme dans vCash()
  });

  it("filtre par période appliqué aux dates (jours, versements, ordres)", () => {
    const s = emptyState();
    s.orders = [order({ paidDate: "2026-12-20" }), order({ id: "o2", paidDate: "2026-11-30" })];
    s.days = [day({ date: "2026-12-02" }), day({ id: "d2", date: "2026-11-15" })];
    s.payouts = [payout({ date: "2026-12-10" }), payout({ id: "p2", date: "2026-10-01" })];
    const k = cashKPIs(s, { period: "month" }, TODAY);
    expect(k.enc).toBe(20000);
    expect(k.sal).toBe(1200);
    expect(k.payouts).toBe(1000);
  });
});

describe("ordDate()", () => {
  it("utilise la date d'encaissement pour les ordres payés, sinon la date de l'ordre", () => {
    expect(ordDate(order({ date: "2026-12-01", paidDate: "2026-12-20" }))).toBe("2026-12-20");
    expect(ordDate(order({ date: "2026-12-01", status: "En cours" }))).toBe("2026-12-01");
    expect(ordDate(order({ date: "2026-12-01", paidDate: undefined }))).toBe("2026-12-01");
  });
});

describe("inRange()", () => {
  it("aujourd'hui / hier / mois / plage de dates", () => {
    expect(inRange(TODAY, { period: "today" }, TODAY)).toBe(true);
    expect(inRange("2026-12-20", { period: "yesterday" }, TODAY)).toBe(true);
    expect(inRange("2026-12-01", { period: "month" }, TODAY)).toBe(true);
    expect(inRange("2026-11-30", { period: "month" }, TODAY)).toBe(false);
    expect(inRange("2026-12-10", { from: "2026-12-05", to: "2026-12-15" }, TODAY)).toBe(true);
    expect(inRange("2026-12-20", { from: "2026-12-05", to: "2026-12-15" }, TODAY)).toBe(false);
  });
});
