import { describe, expect, it } from "vitest";
import { comm, due } from "../src/domain/commission";
import { emptyState, type Day, type Order, type Payout } from "../src/domain/types";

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
  rate: 1000,
  mechId: "m1",
  mechPart: 500,
  ...over,
});

const payout = (over: Partial<Payout> = {}): Payout => ({
  id: "p1",
  amount: 1000,
  date: "2026-12-01",
  note: "",
  ...over,
});

describe("comm()", () => {
  it("ordre Payé : prix × taux", () => {
    expect(comm(order({ price: 20000, rate: 35, status: "Payé" }))).toBe(7000);
  });

  it("ordre Partiellement payé : montant encaissé × taux", () => {
    expect(comm(order({ price: 20000, amountPaid: 10000, rate: 35, status: "Partiellement payé" }))).toBe(3500);
  });

  it("ordre En cours ou Terminé : 0", () => {
    expect(comm(order({ status: "En cours" }))).toBe(0);
    expect(comm(order({ status: "Terminé" }))).toBe(0);
  });

  it("tolère les valeurs manquantes (anciens ordres)", () => {
    expect(comm(order({ price: undefined as unknown as number, rate: undefined as unknown as number }))).toBe(0);
  });
});

describe("due() mécanicien", () => {
  it("commissions − parts apprentis − versements", () => {
    const s = emptyState();
    s.orders = [order()]; // commission 7000
    s.days = [day({ mechPart: 500 })];
    s.payouts = [payout({ mechId: "m1", amount: 1000 })];
    expect(due(s, "mechId", "m1")).toBe(7000 - 500 - 1000);
  });

  it("exemple partage AGENTS.md : commission 900, apprenti 1000/j → reste 400 au mécanicien", () => {
    const s = emptyState();
    s.orders = [order({ price: 2571.428571, rate: 35, status: "Payé" })]; // ~900 de commission
    s.days = [day({ rate: 1000, mechPart: 500 })];
    const commissions = 2571.428571 * 0.35;
    expect(due(s, "mechId", "m1")).toBeCloseTo(commissions - 500, 5);
  });

  it("un reste négatif signifie que le mécanicien doit la différence", () => {
    const s = emptyState();
    s.orders = [order({ price: 2000, rate: 35, status: "Payé" })]; // 700
    s.days = [day({ mechPart: 500 }), day({ id: "d2", mechPart: 500 })]; // 1000
    expect(due(s, "mechId", "m1")).toBe(-300);
  });
});

describe("due() apprenti", () => {
  it("salaire acquis − versements (peut être négatif)", () => {
    const s = emptyState();
    s.days = [day({ rate: 1000 }), day({ id: "d2", rate: 1200 })];
    s.payouts = [payout({ apprId: "a1", amount: 3000 })];
    expect(due(s, "apprId", "a1")).toBe(2200 - 3000);
  });
});
