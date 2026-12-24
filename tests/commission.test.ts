import { describe, expect, it } from "vitest";
import {
  avanceRestante,
  commissionDelta,
  comm,
  due,
  imputedTo,
  soldeNet,
  versementsPaid,
} from "../src/domain/commission";
import { emptyState, type Day, type Imputation, type Order, type Payout } from "../src/domain/types";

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
  mechPart: 0,
  ...over,
});

const payout = (over: Partial<Payout> = {}): Payout => ({
  id: "p1",
  amount: 1000,
  date: "2026-12-01",
  note: "",
  ...over,
});

const imputation = (over: Partial<Imputation> = {}): Imputation => ({
  id: "i1",
  mechId: "",
  apprId: "",
  orderId: "",
  amount: 1000,
  date: "2026-12-02",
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
  it("commissions − versements", () => {
    const s = emptyState();
    s.orders = [order()]; // commission 7000
    s.payouts = [payout({ mechId: "m1", amount: 1000 })];
    expect(due(s, "mechId", "m1")).toBe(6000);
  });

  it("le mécanicien ne paie pas l'apprenti : une ancienne part apprenti (mechPart) est ignorée", () => {
    const s = emptyState();
    s.orders = [order({ price: 9000, rate: 10, status: "Payé" })]; // 900 de commission
    s.days = [day({ rate: 1000, mechPart: 500 })]; // ancienne donnée : ne doit rien changer
    expect(due(s, "mechId", "m1")).toBe(900);
  });

  it("un reste négatif signifie que le mécanicien a reçu une avance", () => {
    const s = emptyState();
    s.orders = [order({ price: 2000, rate: 35, status: "Payé" })]; // 700
    s.payouts = [payout({ mechId: "m1", amount: 1000 })];
    expect(due(s, "mechId", "m1")).toBe(-300);
  });
});

describe("due() apprenti", () => {
  it("salaire acquis − versements (payé à 100 % par l'atelier)", () => {
    const s = emptyState();
    s.days = [day({ rate: 1000 }), day({ id: "d2", rate: 1200 })];
    s.payouts = [payout({ apprId: "a1", amount: 3000 })];
    expect(due(s, "apprId", "a1")).toBe(2200 - 3000);
  });
});

describe("acomptes et imputations", () => {
  it("un acompte n'est jamais déduit automatiquement : avance restante et payable séparés", () => {
    const s = emptyState();
    s.orders = [order({ price: 10000, rate: 35 })]; // commission 3 500
    s.payouts = [payout({ mechId: "m1", amount: 5000, kind: "acompte" })];
    expect(versementsPaid(s, "mechId", "m1")).toBe(0);
    expect(avanceRestante(s, "mechId", "m1")).toBe(5000);
    expect(due(s, "mechId", "m1")).toBe(3500); // commission payable ≠ −1500
    expect(soldeNet(s, "mechId", "m1")).toBe(3500 - 5000); // −1 500
  });

  it("exemple validé : imputation 3 000 sur acompte 5 000 et commission 3 500", () => {
    const s = emptyState();
    s.orders = [order({ price: 10000, rate: 35 })];
    s.payouts = [payout({ mechId: "m1", amount: 5000, kind: "acompte" })];
    const avant = soldeNet(s, "mechId", "m1");

    s.imputations = [imputation({ mechId: "m1", orderId: "o1", amount: 3000 })];
    expect(imputedTo(s, "mechId", "m1")).toBe(3000);
    expect(avanceRestante(s, "mechId", "m1")).toBe(2000);
    expect(due(s, "mechId", "m1")).toBe(500);
    expect(soldeNet(s, "mechId", "m1")).toBe(-1500);
    expect(soldeNet(s, "mechId", "m1")).toBe(avant); // invariant
  });

  it("sans ordre payé, une avance reste entière et le dû est 0", () => {
    const s = emptyState();
    s.payouts = [payout({ mechId: "m1", amount: 5000, kind: "acompte" })];
    expect(avanceRestante(s, "mechId", "m1")).toBe(5000);
    expect(due(s, "mechId", "m1")).toBe(0);
  });

  it("imputations apprenti : avance restante = acomptes − imputations, salaire payable réduit", () => {
    const s = emptyState();
    s.days = [day({ rate: 1000 }), day({ id: "d2", rate: 1200 })]; // 2 200
    s.payouts = [payout({ apprId: "a1", amount: 1000, kind: "acompte" })];
    s.imputations = [imputation({ apprId: "a1", amount: 700 })];
    expect(avanceRestante(s, "apprId", "a1")).toBe(300);
    expect(due(s, "apprId", "a1")).toBe(1500);
    expect(soldeNet(s, "apprId", "a1")).toBe(1200);
  });

  it("avance jamais négative (imputations supérieures aux acomptes)", () => {
    const s = emptyState();
    s.orders = [order({ price: 10000, rate: 35 })];
    s.imputations = [imputation({ mechId: "m1", amount: 500 })];
    expect(avanceRestante(s, "mechId", "m1")).toBe(0);
  });

  it("commissionDelta : partiel puis solde ; ordre à prix 0 nouvellement saisi", () => {
    const o = order({ price: 10000, rate: 35, status: "En cours", amountPaid: 0 });
    expect(commissionDelta(o, "En cours", 4000)).toBe(1400);
    expect(commissionDelta({ ...o, amountPaid: 4000 }, "Partiellement payé", 6000)).toBe(2100);
    expect(commissionDelta({ ...order({ price: 10000, rate: 35 }), amountPaid: 0 }, "En cours", 10000)).toBe(3500);
    expect(commissionDelta({ ...o, amountPaid: 0 }, null, 0)).toBe(0);
    expect(commissionDelta(order({ price: 10000, rate: 0 }), "En cours", 10000)).toBe(0);
  });
});
