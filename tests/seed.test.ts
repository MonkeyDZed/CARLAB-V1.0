import { describe, expect, it } from "vitest";
import { backfillFromOrders } from "../src/domain/registry";
import { SEED_DATA } from "../src/domain/seed";
import { emptyState, type AppState } from "../src/domain/types";

describe("SEED_DATA", () => {
  it("contient le jeu de démonstration d'origine", () => {
    expect(SEED_DATA.orders).toHaveLength(83);
    expect(SEED_DATA.mechanics).toHaveLength(2);
    expect(SEED_DATA.apprentices).toHaveLength(1);
    expect(SEED_DATA.payouts).toHaveLength(25);
    expect(SEED_DATA.days).toHaveLength(72);
  });

  it("après backfill (première visite), clients et véhicules sont créés depuis les ordres", () => {
    const s: AppState = Object.assign(emptyState(), structuredClone(SEED_DATA));
    expect(s.clients).toHaveLength(0);
    expect(s.vehicles).toHaveLength(0);
    backfillFromOrders(s);
    expect(s.clients.length).toBeGreaterThan(10);
    expect(s.vehicles.length).toBeGreaterThan(50);
    // chaque véhicule est rattaché à un client existant quand l'ordre en a un
    const ids = new Set(s.clients.map((c) => c.id));
    expect(s.vehicles.every((v) => !v.clientId || ids.has(v.clientId))).toBe(true);
  });
});
