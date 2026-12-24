import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createApp } from "../server/app";
import { hasState, openDatabase, readState, writeState, type DB } from "../server/db";
import { emptyState, type AppState } from "../src/domain/types";

const sampleState = (): AppState => {
  const s = emptyState();
  s.mechanics = [{ id: "m1", name: "Karim", rate: 35 }];
  s.apprentices = [{ id: "a1", name: "Sofiane", daily: 1200, mechId: "m1" }];
  s.orders = [
    {
      id: "o1",
      date: "2026-12-01",
      plate: "39288 219 22",
      vehicle: "Fiat Doblo",
      client: "Yacine",
      type: "Plaquettes AV",
      price: 20000,
      mechId: "m1",
      rate: 35,
      status: "Payé",
      amountPaid: 20000,
      paidDate: "2026-12-20",
    },
    {
      id: "o2",
      date: "2026-12-02",
      plate: "16263 221 22",
      vehicle: "Toyota Hilux",
      client: "Khaled S.",
      type: "Rotules",
      price: 17000,
      mechId: "",
      rate: 0,
      status: "En cours",
      amountPaid: 0,
    },
  ];
  s.days = [{ id: "d1", apprId: "a1", date: "2026-12-02", rate: 1200, mechId: "m1", mechPart: 600 }];
  s.payouts = [{ id: "p1", mechId: "m1", apprId: "", amount: 2500, date: "2026-12-10", note: "Acompte" }];
  s.imputations = [{ id: "i1", mechId: "m1", apprId: "", orderId: "o1", amount: 1000, date: "2026-12-12" }];
  s.clients = [{ id: "c1", name: "Yacine", phone: "" }];
  s.vehicles = [{ id: "v1", plate: "39288 219 22", model: "Fiat Doblo", clientId: "c1" }];
  return s;
};

const freshDb = (): DB => openDatabase(":memory:");

describe("couche SQLite", () => {
  it("une base neuve est vide puis contient l'état après écriture", () => {
    const db = freshDb();
    expect(hasState(db)).toBe(false);
    writeState(db, sampleState());
    expect(hasState(db)).toBe(true);
    const back = readState(db);
    expect(back.orders).toHaveLength(2);
    expect(back.mechanics).toEqual([{ id: "m1", name: "Karim", rate: 35 }]);
  });

  it("round-trip complet sans perte (tous les champs)", () => {
    const db = freshDb();
    const s = sampleState();
    s.payouts.push({ id: "p2", mechId: "", apprId: "a1", amount: 1000, date: "2026-12-11", note: "Avance", kind: "acompte" });
    writeState(db, s);
    expect(readState(db)).toEqual(s);
  });

  it("migre une ancienne base sans colonne kind ni table imputations", () => {
    // Cas réel : fichier disque créé avec l'ancien schéma (sans `kind` ni `imputations`).
    const dir = mkdtempSync(join(tmpdir(), "carlab-mig-"));
    const file = join(dir, "old.db");
    try {
      const old = openDatabase(file);
      old.exec("DROP TABLE imputations");
      old.exec("DROP TABLE payouts");
      old.exec(
        "CREATE TABLE payouts (id TEXT PRIMARY KEY, mech_id TEXT NOT NULL DEFAULT '', appr_id TEXT NOT NULL DEFAULT '', amount REAL NOT NULL, date TEXT NOT NULL, note TEXT NOT NULL DEFAULT '')"
      );
      old.exec(
        "INSERT INTO payouts (id, mech_id, appr_id, amount, date, note) VALUES ('old', 'm1', '', 500, '2026-12-01', 'Ancien')"
      );
      // Base créée par l'ancienne version : aucune migration numérotée encore appliquée.
      old.exec("PRAGMA user_version = 0");
      old.close();

      const migrated = openDatabase(file);
      const s = readState(migrated);
      expect(s.payouts).toHaveLength(1);
      expect(s.payouts[0].amount).toBe(500);
      expect(s.payouts[0].kind).toBeUndefined(); // versement legacy, traité comme tel
      expect(s.imputations).toEqual([]);
      migrated.close();
      // Réouverture : migration idempotente, aucune erreur.
      const again = openDatabase(file);
      expect(readState(again).payouts).toHaveLength(1);
      again.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("persiste sur disque après fermeture/réouverture", () => {
    const dir = mkdtempSync(join(tmpdir(), "carlab-"));
    const file = join(dir, "test.db");
    try {
      const db1 = openDatabase(file);
      writeState(db1, sampleState());
      db1.close();
      const db2 = openDatabase(file);
      expect(readState(db2)).toEqual(sampleState());
      db2.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("API HTTP", () => {
  it("GET /api/health", async () => {
    const app = createApp(freshDb());
    const res = await app.request("/api/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, version: null });
  });

  it("PUT /api/state puis GET /api/state", async () => {
    const app = createApp(freshDb());
    const put = await app.request("/api/state", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(sampleState()),
    });
    expect(put.status).toBe(200);

    const res = await app.request("/api/state");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(sampleState());
  });

  it("PUT /api/state rejette un corps invalide", async () => {
    const app = createApp(freshDb());
    const res = await app.request("/api/state", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ foo: 1 }),
    });
    expect(res.status).toBe(400);
  });

  it("GET /api/export renvoie une sauvegarde JSON téléchargeable", async () => {
    const app = createApp(freshDb());
    await app.request("/api/state", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(sampleState()),
    });
    const res = await app.request("/api/export");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-disposition")).toContain("carlab-sauvegarde-");
    const json = JSON.parse(await res.text());
    expect(json.orders).toHaveLength(2);
  });

  it("PUT normalise un backup sans clients/véhicules (backfill)", async () => {
    const app = createApp(freshDb());
    const s = sampleState() as Partial<AppState>;
    delete s.clients;
    delete s.vehicles;
    await app.request("/api/state", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(s),
    });
    const json = (await (await app.request("/api/state")).json()) as AppState;
    expect(json.clients.length).toBeGreaterThan(0);
    expect(json.vehicles.length).toBeGreaterThan(0);
  });
});
