import { describe, expect, it } from "vitest";
import { ledgerData } from "../src/domain/ledger";
import { emptyState, type Day, type Order } from "../src/domain/types";

const order = (over: Partial<Order> = {}): Order => ({
  id: "o1",
  date: "2026-12-01",
  plate: "",
  vehicle: "",
  client: "",
  type: "",
  price: 10000,
  mechId: "m1",
  rate: 35,
  status: "Payé",
  amountPaid: 10000,
  paidDate: "2026-12-01",
  ...over,
});

const day = (over: Partial<Day> = {}): Day => ({
  id: "d1",
  apprId: "a1",
  date: "2026-12-01",
  rate: 1000,
  mechId: "",
  mechPart: 0,
  ...over,
});

describe("ledgerData()", () => {
  it("relevé mécanicien : crédit commission, acompte, imputation et solde courant", () => {
    const s = emptyState();
    s.orders = [order()]; // commission 3 500
    s.payouts = [
      { id: "p1", mechId: "m1", apprId: "", amount: 5000, date: "2026-12-02", note: "", kind: "acompte" },
      { id: "p2", mechId: "m1", apprId: "", amount: 300, date: "2026-12-05", note: "Solde" },
    ];
    s.imputations = [{ id: "i1", mechId: "m1", apprId: "", orderId: "o1", amount: 3000, date: "2026-12-03" }];

    const d = ledgerData(s, "mechId", "m1");
    expect(d.acquis).toBe(3500);
    expect(d.acomptes).toBe(5000);
    expect(d.versements).toBe(300);
    expect(d.imputations).toBe(3000);
    expect(d.payable).toBe(200);
    expect(d.avance).toBe(2000);
    expect(d.soldeNet).toBe(200 - 2000); // −1 800

    expect(d.entries.map((e) => e.kind)).toEqual(["commission", "acompte", "imputation", "versement"]);
    expect(d.entries.map((e) => e.solde)).toEqual([3500, -1500, -1500, -1800]);
    // L'imputation ne touche pas la caisse : solde inchangé après elle.
    expect(d.entries[2].credit).toBe(0);
    expect(d.entries[2].debit).toBe(0);
    expect(d.entries[2].imputation).toBe(3000);
  });

  it("relevé apprenti : salaire par jour pointé et imputation d'acompte", () => {
    const s = emptyState();
    s.days = [day(), day({ id: "d2", date: "2026-12-02", rate: 1200 })];
    s.payouts = [{ id: "p1", mechId: "", apprId: "a1", amount: 1000, date: "2026-12-02", note: "", kind: "acompte" }];
    s.imputations = [{ id: "i1", mechId: "", apprId: "a1", orderId: "", amount: 700, date: "2026-12-03" }];

    const d = ledgerData(s, "apprId", "a1");
    expect(d.acquis).toBe(2200);
    expect(d.payable).toBe(1500);
    expect(d.avance).toBe(300);
    expect(d.soldeNet).toBe(1200);
    expect(d.entries.map((e) => e.kind)).toEqual(["salaire", "salaire", "acompte", "imputation"]);
    expect(d.entries.map((e) => e.solde)).toEqual([1000, 2200, 1200, 1200]);
  });

  it("aucun mouvement : relevé vide", () => {
    const d = ledgerData(emptyState(), "mechId", "m1");
    expect(d.entries).toEqual([]);
    expect(d.soldeNet).toBe(0);
  });
});
