import { describe, expect, it } from "vitest";
import { clientsData, commissionsData, dailyData, productivityData } from "../src/domain/stats";
import { emptyState, type Order } from "../src/domain/types";

const order = (over: Partial<Order> = {}): Order => ({
  id: "o1",
  date: "2026-12-01",
  plate: "",
  vehicle: "",
  client: "",
  type: "",
  price: 1000,
  mechId: "",
  rate: 0,
  status: "Payé",
  amountPaid: 1000,
  ...over,
});

describe("dailyData()", () => {
  it("facturé par date d'ordre, encaissé par date d'encaissement, null après aujourd'hui", () => {
    const s = emptyState();
    s.orders = [
      order({ id: "o1", date: "2026-12-01", paidDate: "2026-12-03", price: 5000 }),
      order({ id: "o2", date: "2026-12-02", status: "Partiellement payé", price: 4000, amountPaid: 1500, paidDate: "2026-12-02" }),
    ];
    const d = dailyData(s, "2026-12", "2026-12-03");
    expect(d.labels[0]).toBe("1");
    expect(d.facture[0]).toBe(5000);
    expect(d.encaisse[0]).toBe(0);
    expect(d.facture[1]).toBe(4000);
    expect(d.encaisse[1]).toBe(1500);
    expect(d.encaisse[2]).toBe(5000); // encaissement du 3
    expect(d.facture[3]).toBeNull(); // après aujourd'hui (le 4)
  });
});

describe("commissionsData() / productivityData()", () => {
  it("agrège versé, reste, CA, marge et nombre d'ordres par mécanicien", () => {
    const s = emptyState();
    s.mechanics = [
      { id: "m1", name: "Karim", rate: 35 },
      { id: "m2", name: "Mehdi", rate: 20 },
    ];
    s.orders = [
      order({ id: "o1", mechId: "m1", price: 10000, rate: 30 }),
      order({ id: "o2", mechId: "m1", price: 5000, rate: 30, status: "En cours", amountPaid: 0 }),
    ];
    s.payouts = [{ id: "p1", mechId: "m1", amount: 1000, date: "2026-12-01", note: "" }];
    const c = commissionsData(s);
    expect(c.labels).toEqual(["Karim", "Mehdi"]);
    expect(c.versee).toEqual([1000, 0]);
    expect(c.reste).toEqual([2000, 0]); // 3000 commission − 1000 versé
    const p = productivityData(s);
    expect(p.ca).toEqual([15000, 0]);
    expect(p.nb).toEqual([2, 0]);
    expect(p.marge).toEqual([15000 - 4500, 0]);
  });

  it("graphique commissions : acompte et imputation ne faussent plus le versé ni le reste", () => {
    const s = emptyState();
    s.mechanics = [{ id: "m1", name: "Karim", rate: 35 }];
    s.orders = [order({ id: "o1", mechId: "m1", price: 10000, rate: 35 })]; // commission 3 500
    s.payouts = [{ id: "p1", mechId: "m1", amount: 5000, date: "2026-12-01", note: "", kind: "acompte" }];
    s.imputations = [{ id: "i1", mechId: "m1", apprId: "", orderId: "o1", amount: 3000, date: "2026-12-02" }];
    const c = commissionsData(s);
    expect(c.acquis).toEqual([3500]);
    expect(c.versee).toEqual([0]);
    expect(c.imputee).toEqual([3000]);
    expect(c.reste).toEqual([500]);
    expect(c.acompte).toEqual([2000]);
  });
});

describe("clientsData()", () => {
  it("top clients par CA et fidélité", () => {
    const s = emptyState();
    s.orders = [
      order({ id: "o1", client: "A", price: 1000 }),
      order({ id: "o2", client: "A", price: 2000 }),
      order({ id: "o3", client: "B", price: 5000 }),
      order({ id: "o4", client: "", price: 9999 }),
    ];
    const c = clientsData(s);
    expect(c.labels).toEqual(["B", "A"]);
    expect(c.ca).toEqual([5000, 3000]);
    expect(c.recurrent).toBe(1);
    expect(c.ponctuel).toBe(1);
  });
});
