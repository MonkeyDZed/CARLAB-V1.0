import { describe, expect, it } from "vitest";
import { dashboardData, resteDu } from "../src/domain/dashboard";
import { shiftDate } from "../src/domain/dates";
import { emptyState, type Day, type Order, type Payout } from "../src/domain/types";

const TODAY = "2026-12-21";

const order = (over: Partial<Order> = {}): Order => ({
  id: "o1",
  date: "2026-12-01",
  plate: "",
  vehicle: "",
  client: "",
  type: "",
  price: 10000,
  mechId: "",
  rate: 0,
  status: "Payé",
  amountPaid: 10000,
  ...over,
});

const day = (over: Partial<Day> = {}): Day => ({
  id: "d1",
  apprId: "a1",
  date: "2026-12-02",
  rate: 1000,
  mechId: "",
  mechPart: 0,
  ...over,
});

const payout = (over: Partial<Payout> = {}): Payout => ({
  id: "p1",
  amount: 500,
  date: "2026-12-03",
  note: "",
  ...over,
});

describe("shiftDate()", () => {
  it("décale de jours positifs ou négatifs", () => {
    expect(shiftDate("2026-12-21", -7)).toBe("2026-12-14");
    expect(shiftDate("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftDate("2026-03-01", -1)).toBe("2026-02-28");
  });
});

describe("dashboardData()", () => {
  it("état vide : tout à zéro, aucune liste", () => {
    const d = dashboardData(emptyState(), TODAY);
    expect(d.encaisseToday).toBe(0);
    expect(d.caMonth).toBe(0);
    expect(d.resteAtelierMonth).toBe(0);
    expect(d.aEncaisser).toBe(0);
    expect(d.duMecanos).toBe(0);
    expect(d.duApprentis).toBe(0);
    expect(d.derniers).toEqual([]);
    expect(d.aRelancer).toEqual([]);
    expect(d.impayesAnciens).toBe(0);
  });

  it("encaissé du jour : prix des payés du jour + acomptes des partiels du jour", () => {
    const s = emptyState();
    s.orders = [
      order({ id: "o1", paidDate: TODAY, status: "Payé", price: 5000 }),
      order({ id: "o2", paidDate: TODAY, status: "Partiellement payé", price: 10000, amountPaid: 3000 }),
      order({ id: "o3", paidDate: "2026-12-20", status: "Payé", price: 7000 }),
      order({ id: "o4", status: "En cours", date: TODAY, price: 9000, amountPaid: 0 }),
    ];
    const d = dashboardData(s, TODAY);
    expect(d.encaisseToday).toBe(8000);
    expect(d.nbEncaissementsToday).toBe(2);
  });

  it("CA du mois et reste atelier du mois (= enc − cm − sal)", () => {
    const s = emptyState();
    s.orders = [
      order({ id: "o1", date: "2026-12-05", paidDate: "2026-12-05", price: 20000, mechId: "m1", rate: 35 }),
      order({ id: "o2", date: "2026-11-30", paidDate: "2026-11-30", price: 9000 }),
    ];
    s.mechanics = [{ id: "m1", name: "Karim", rate: 35 }];
    s.days = [day({ date: "2026-12-10", rate: 1200 }), day({ id: "d2", date: "2026-11-10", rate: 500 })];
    const d = dashboardData(s, TODAY);
    expect(d.caMonth).toBe(20000);
    expect(d.nbOrdresMonth).toBe(1);
    expect(d.encaisseMonth).toBe(20000);
    expect(d.resteAtelierMonth).toBe(20000 - 7000 - 1200); // 11 800
  });

  it("à encaisser : somme des restes des ordres non soldés uniquement", () => {
    const s = emptyState();
    s.orders = [
      order({ id: "o1", status: "En cours", price: 5000, amountPaid: 0 }),
      order({ id: "o2", status: "Terminé", price: 3000, amountPaid: 0 }),
      order({ id: "o3", status: "Partiellement payé", price: 10000, amountPaid: 4000 }),
      order({ id: "o4", status: "Payé", price: 8000, amountPaid: 8000 }),
      order({ id: "o5", status: "Payé", price: 8000, amountPaid: 12000 }), // trop-perçu : reste 0
    ];
    const d = dashboardData(s, TODAY);
    expect(resteDu(s.orders[4])).toBe(0);
    expect(d.aEncaisser).toBe(5000 + 3000 + 6000);
    expect(d.nbNonSoldes).toBe(3);
    expect(d.enCours).toBe(2);
  });

  it("dû mécaniciens / apprentis : soldes positifs seulement (avances ignorées)", () => {
    const s = emptyState();
    s.mechanics = [
      { id: "m1", name: "Karim", rate: 35 },
      { id: "m2", name: "Mehdi", rate: 20 },
    ];
    s.apprentices = [
      { id: "a1", name: "Amine", daily: 1000, mechId: "" },
      { id: "a2", name: "Sofiane", daily: 1000, mechId: "" },
    ];
    s.orders = [order({ id: "o1", mechId: "m1", rate: 30, price: 10000, status: "Payé" })]; // Karim : 3000
    s.payouts = [
      payout({ id: "p1", mechId: "m1", amount: 1000 }), // Karim dû 2000
      payout({ id: "p2", mechId: "m2", amount: 500 }), // Mehdi avance : dû −500 → 0
      payout({ id: "p3", apprId: "a2", amount: 1500 }), // Sofiane avance → 0
    ];
    s.days = [day({ apprId: "a1", rate: 1000 })]; // Amine dû 1000
    const d = dashboardData(s, TODAY);
    expect(d.duMecanos).toBe(2000);
    expect(d.duApprentis).toBe(1000);
  });

  it("avances à récupérer et trésorerie disponible du mois (hors imputations)", () => {
    const s = emptyState();
    s.mechanics = [{ id: "m1", name: "Karim", rate: 35 }];
    s.apprentices = [{ id: "a1", name: "Sofiane", daily: 1200, mechId: "" }];
    s.orders = [order({ id: "o1", mechId: "m1", date: "2026-12-10", paidDate: "2026-12-10", price: 10000, rate: 35 })];
    s.days = [day({ date: "2026-12-10", rate: 1000 })];
    s.payouts = [
      payout({ id: "p1", mechId: "m1", amount: 5000, kind: "acompte", date: "2026-12-11" }),
      payout({ id: "p2", apprId: "a1", amount: 400, kind: "acompte", date: "2026-12-11" }),
      payout({ id: "p3", mechId: "m1", amount: 300, date: "2026-12-12" }),
    ];
    s.imputations = [{ id: "i1", mechId: "m1", apprId: "", orderId: "o1", amount: 3000, date: "2026-12-12" }];
    const d = dashboardData(s, TODAY);
    expect(d.duMecanos).toBe(3500 - 300 - 3000); // 200 payable
    expect(d.duApprentis).toBe(1000); // salaire acquis, acompte non déduit automatiquement
    expect(d.avancesMecanos).toBe(2000);
    expect(d.avancesApprentis).toBe(400);
    expect(d.avancesTotal).toBe(2400);
    expect(d.tresorerieDispoMonth).toBe(10000 - 5700); // 4300 : encaissé − tous les versements/acomptes
  });

  it("derniers ordres : tri date desc, limite 5, ajout le plus récent d'abord à date égale", () => {
    const s = emptyState();
    const dates = ["2026-12-01", "2026-12-10", "2026-12-10", "2026-12-05", "2026-12-15", "2026-12-03"];
    s.orders = dates.map((date, i) => order({ id: `o${i}`, date, plate: `P${i}` }));
    const d = dashboardData(s, TODAY);
    expect(d.derniers.map((o) => o.id)).toEqual(["o4", "o2", "o1", "o3", "o5"]);
  });

  it("à relancer : ordres non soldés les plus anciens ; impayés anciens (> 7 jours)", () => {
    const s = emptyState();
    s.orders = [
      order({ id: "recent", date: "2026-12-20", status: "En cours", price: 1000, amountPaid: 0 }),
      order({ id: "old1", date: "2026-12-01", status: "En cours", price: 1000, amountPaid: 0 }),
      order({ id: "old2", date: "2026-12-02", status: "Partiellement payé", price: 2000, amountPaid: 500 }),
      order({ id: "paidOld", date: "2026-11-01", status: "Payé", price: 5000, amountPaid: 5000 }),
      order({ id: "cutoff", date: "2026-12-14", status: "Terminé", price: 1000, amountPaid: 0 }), // pile 7 jours : pas "ancien"
    ];
    const d = dashboardData(s, TODAY);
    expect(d.aRelancer.map((o) => o.id)).toEqual(["old1", "old2", "cutoff", "recent"]);
    expect(d.impayesAnciens).toBe(2);
  });
});
