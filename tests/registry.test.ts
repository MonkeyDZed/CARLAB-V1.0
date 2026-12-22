import { describe, expect, it } from "vitest";
import { backfillFromOrders, norm, nplate, syncFromOrder, upsertClient, upsertVehicle } from "../src/domain/registry";
import { emptyState, type Order } from "../src/domain/types";

const gen = (() => {
  let n = 0;
  return () => "id" + (++n);
})();

const order = (over: Partial<Order> = {}): Order => ({
  id: "o1",
  date: "2026-12-01",
  plate: "",
  vehicle: "",
  client: "",
  type: "",
  price: 0,
  mechId: "",
  rate: 0,
  status: "En cours",
  amountPaid: 0,
  ...over,
});

describe("norm() / nplate()", () => {
  it("normalise les noms (trim, casse, espaces)", () => {
    expect(norm("  Karim   Ben ")).toBe("karim ben");
    expect(norm(undefined)).toBe("");
  });

  it("normalise les immatriculations (casse, espaces, tirets)", () => {
    expect(nplate("39288 219-22")).toBe("3928821922");
    expect(nplate("abc-123")).toBe("ABC123");
  });
});

describe("upsertClient()", () => {
  it("déduplique par nom normalisé et retourne l'id existant", () => {
    const s = emptyState();
    const id1 = upsertClient(s, "Imène", gen);
    const id2 = upsertClient(s, " imène ", gen);
    expect(id2).toBe(id1);
    expect(s.clients).toHaveLength(1);
    expect(s.clients[0].name).toBe("Imène");
  });

  it("ignore les noms vides", () => {
    const s = emptyState();
    expect(upsertClient(s, "   ", gen)).toBe("");
    expect(s.clients).toHaveLength(0);
  });
});

describe("upsertVehicle()", () => {
  it("la plaque est la clé forte : première inscription gagnante", () => {
    const s = emptyState();
    const id1 = upsertVehicle(s, "12345 111 22", "Clio 4", "c1", gen);
    const id2 = upsertVehicle(s, "12345-111-22", "Symbol", "c2", gen);
    expect(id2).toBe(id1);
    expect(s.vehicles).toHaveLength(1);
    expect(s.vehicles[0].model).toBe("Clio 4");
    expect(s.vehicles[0].clientId).toBe("c1");
  });

  it("sans plaque, le modèle sert de clé", () => {
    const s = emptyState();
    const id1 = upsertVehicle(s, "", "Golf 7 1.6 TDI", "c1", gen);
    const id2 = upsertVehicle(s, "", "golf 7 1.6 tdi", "c2", gen);
    expect(id2).toBe(id1);
    expect(s.vehicles).toHaveLength(1);
  });

  it("retourne '' si ni plaque ni modèle", () => {
    const s = emptyState();
    expect(upsertVehicle(s, "  ", "  ", "", gen)).toBe("");
  });
});

describe("backfillFromOrders()", () => {
  it("crée clients et véhicules depuis les ordres (tri par date)", () => {
    const s = emptyState();
    s.orders = [
      order({ id: "o1", date: "2026-01-01", plate: "111", vehicle: "Clio", client: "Imene" }),
      order({ id: "o2", date: "2026-01-02", plate: "222", vehicle: "Clio", client: "imene " }),
      order({ id: "o3", date: "2026-01-03", plate: "", vehicle: "Symbol", client: "Karim" }),
    ];
    backfillFromOrders(s, gen);
    expect(s.clients).toHaveLength(2);
    expect(s.vehicles).toHaveLength(3);
    const imene = s.clients.find((c) => norm(c.name) === "imene")!;
    const v1 = s.vehicles.find((v) => nplate(v.plate) === "111")!;
    const v2 = s.vehicles.find((v) => nplate(v.plate) === "222")!;
    expect(v1.clientId).toBe(imene.id);
    expect(v2.clientId).toBe(imene.id);
    expect(v1.model).toBe("Clio");
    expect(v2.model).toBe("Clio");
  });
});

describe("syncFromOrder()", () => {
  it("renomme le client orphelin quand l'ordre change de nom", () => {
    const s = emptyState();
    const cid = upsertClient(s, "Ancien Nom", gen);
    const o = order({ id: "o1", client: "Ancien Nom", plate: "" });
    s.orders = [o];
    o.client = "Nouveau Nom";
    syncFromOrder(s, o, { client: "Ancien Nom", plate: "" }, gen);
    expect(s.clients.find((c) => c.id === cid)!.name).toBe("Nouveau Nom");
  });

  it("ne renomme pas si un autre ordre utilise encore l'ancien nom", () => {
    const s = emptyState();
    upsertClient(s, "Ancien Nom", gen);
    s.orders = [order({ id: "o1", client: "Ancien Nom" }), order({ id: "o2", client: "Ancien Nom" })];
    const o = s.orders[0];
    o.client = "Nouveau Nom";
    syncFromOrder(s, o, { client: "Ancien Nom", plate: "" }, gen);
    expect(s.clients.find((c) => norm(c.name) === "ancien nom")).toBeTruthy();
  });
});
