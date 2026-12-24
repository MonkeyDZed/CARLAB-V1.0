import { describe, expect, it } from "vitest";
import { loadState, normalizeImport, serializeState } from "../src/domain/migrate";
import { emptyState, type AppState, type Order } from "../src/domain/types";

const order = (over: Partial<Order> = {}): Order => ({
  id: "o1",
  date: "2026-12-01",
  plate: "111",
  vehicle: "Clio",
  client: "Imene",
  type: "",
  price: 5000,
  mechId: "",
  rate: 0,
  status: "Payé",
  amountPaid: 5000,
  ...over,
});

const baseState = (): AppState => {
  const s = emptyState();
  s.orders = [order()];
  return s;
};

describe("loadState()", () => {
  it("premier lancement : charge le seed sans migration", () => {
    const seed = baseState();
    const r = loadState({ raw: null, storedVer: null, seed });
    expect(r.state.orders).toHaveLength(1);
    expect(r.migrated).toBe(false);
    expect(r.version).toBe("4");
  });

  it("ancienne version : backfill clients/véhicules + normalisation des ordres", () => {
    const stored = JSON.stringify({
      orders: [{ ...order(), amountPaid: undefined, rate: undefined }],
      mechanics: [],
    });
    const r = loadState({ raw: stored, storedVer: "2" });
    expect(r.migrated).toBe(true);
    expect(r.state.orders[0].amountPaid).toBe(0);
    expect(r.state.orders[0].rate).toBe(0);
    expect(r.state.clients).toHaveLength(1);
    expect(r.state.vehicles).toHaveLength(1);
  });

  it("version à jour : aucune migration, répertoire intact", () => {
    const s = baseState();
    s.clients = [{ id: "cX", name: "Existant", phone: "" }];
    const r = loadState({ raw: JSON.stringify(s), storedVer: "4" });
    expect(r.migrated).toBe(false);
    expect(r.state.clients).toEqual([{ id: "cX", name: "Existant", phone: "" }]);
  });

  it("ne perd jamais les données stockées", () => {
    const s = baseState();
    const r = loadState({ raw: JSON.stringify(s), storedVer: "4" });
    expect(r.state.orders).toHaveLength(1);
    expect(r.state.orders[0].price).toBe(5000);
  });

  it("ancienne sauvegarde sans imputations : ajoute la collection vide et garde les versements sans kind", () => {
    const old = {
      ...JSON.parse(serializeState(baseState())),
      payouts: [{ id: "p1", mechId: "m1", apprId: "", amount: 1000, date: "2026-12-01", note: "" }],
    };
    delete old.imputations;
    const r = loadState({ raw: JSON.stringify(old), storedVer: "3" });
    expect(r.migrated).toBe(true);
    expect(r.state.imputations).toEqual([]);
    expect(r.state.payouts[0].kind).toBeUndefined();
  });
});

describe("normalizeImport()", () => {
  it("accepte une sauvegarde complète (round-trip sans perte)", () => {
    const s = baseState();
    s.clients = [{ id: "c1", name: "Imene", phone: "0555" }];
    s.vehicles = [{ id: "v1", plate: "111", model: "Clio", clientId: "c1" }];
    const imported = normalizeImport(JSON.parse(serializeState(s)));
    expect(imported).toEqual(s);
  });

  it("backfill clients/véhicules et imputations si absents de la sauvegarde", () => {
    const s = baseState() as Partial<AppState>;
    delete s.clients;
    delete s.vehicles;
    delete s.imputations;
    const imported = normalizeImport(s);
    expect(imported.clients).toHaveLength(1);
    expect(imported.vehicles).toHaveLength(1);
    expect(imported.imputations).toEqual([]);
  });

  it("rejette un fichier invalide", () => {
    expect(() => normalizeImport({ foo: 1 })).toThrow("invalide");
    expect(() => normalizeImport(null)).toThrow("invalide");
  });
});
