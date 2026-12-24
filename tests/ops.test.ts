import { DatabaseSync } from "node:sqlite";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createApp } from "../server/app";
import { createBackup, isBackupName, listBackups, restoreBackup } from "../server/backup";
import { checkIntegrity, openDatabase, readState, SCHEMA_VERSION, writeState, type DB } from "../server/db";
import { acquireInstanceLock } from "../server/lock";
import { backupsDirFor, defaultDataDir, migrateLegacyDatabase, resolveDbPath } from "../server/paths";
import { emptyState, type AppState } from "../src/domain/types";

const sample = (name = "Karim"): AppState => {
  const s = emptyState();
  s.mechanics = [{ id: "m1", name, rate: 35 }];
  s.orders = [
    {
      id: "o1",
      date: "2026-12-01",
      plate: "39288 219 22",
      vehicle: "Fiat Doblo",
      client: "Yacine",
      type: "Plaquettes",
      price: 20000,
      mechId: "m1",
      rate: 35,
      status: "Payé",
      amountPaid: 20000,
    },
  ];
  return s;
};

const tempDir = (): string => mkdtempSync(join(tmpdir(), "carlab-ops-"));

describe("chemins de données", () => {
  it("Windows : base dans %LOCALAPPDATA%\\CARLAB-Atelier", () => {
    const env = { LOCALAPPDATA: "C:\\Users\\Test\\AppData\\Local" };
    expect(defaultDataDir(env, "win32")).toBe(join("C:\\Users\\Test\\AppData\\Local", "CARLAB-Atelier"));
    expect(resolveDbPath(env, "win32")).toBe(
      join("C:\\Users\\Test\\AppData\\Local", "CARLAB-Atelier", "carlab.db")
    );
    expect(backupsDirFor(resolveDbPath(env, "win32"))).toBe(
      join("C:\\Users\\Test\\AppData\\Local", "CARLAB-Atelier", "backups")
    );
  });

  it("CARLAB_DATA_DIR et CARLAB_DB surchargent le chemin par défaut", () => {
    const env = { CARLAB_DATA_DIR: tempDir(), LOCALAPPDATA: "C:\\Autre" };
    expect(resolveDbPath(env, "win32")).toBe(join(env.CARLAB_DATA_DIR, "carlab.db"));
    const custom = join(tempDir(), "custom.db");
    expect(resolveDbPath({ CARLAB_DB: custom }, "linux")).toBe(custom);
  });

  it("Linux utilise XDG_DATA_HOME ou ~/.local/share", () => {
    expect(defaultDataDir({ XDG_DATA_HOME: "/data/xdg" }, "linux")).toBe(join("/data/xdg", "CARLAB-Atelier"));
    expect(defaultDataDir({}, "linux")).toContain(join(".local", "share", "CARLAB-Atelier"));
  });

  it("reprend l'ancienne base locale au premier lancement seulement", () => {
    const dir = tempDir();
    try {
      const legacy = join(dir, "legacy.db");
      const target = join(dir, "appdata", "carlab.db");
      const old = openDatabase(legacy);
      writeState(old, sample("Ancien"));
      old.close();

      expect(migrateLegacyDatabase(target, legacy)).toBe(true);
      expect(existsSync(target)).toBe(true);
      const migrated = openDatabase(target);
      expect(readState(migrated).mechanics[0].name).toBe("Ancien");
      migrated.close();

      // Deuxième lancement : la cible existe, on ne l'écrase pas.
      expect(migrateLegacyDatabase(target, legacy)).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("verrou d'instance", () => {
  it("refuse un second démarrage puis libère le verrou", () => {
    const dir = tempDir();
    try {
      const lock = acquireInstanceLock(dir, { pid: process.pid });
      expect(existsSync(lock.path)).toBe(true);
      expect(() => acquireInstanceLock(dir, { pid: process.pid })).toThrow(/déjà démarré/);
      lock.release();
      expect(existsSync(lock.path)).toBe(false);
      const again = acquireInstanceLock(dir, { pid: process.pid });
      again.release();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("reprend un verrou laissé par un processus mort", () => {
    const dir = tempDir();
    try {
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, "carlab.lock"), "99999999\n", "utf8");
      const lock = acquireInstanceLock(dir, { pid: process.pid });
      expect(existsSync(lock.path)).toBe(true);
      expect(() => acquireInstanceLock(dir, { pid: process.pid })).toThrow(/déjà démarré/);
      lock.release();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("migrations et intégrité", () => {
  it("base neuve : user_version à jour et intégrité OK", () => {
    const db = openDatabase(":memory:");
    const version = (db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version;
    expect(version).toBe(SCHEMA_VERSION);
    expect(checkIntegrity(db).ok).toBe(true);
  });

  it("ancienne base : sauvegarde préalable puis migration vers le schéma courant", () => {
    const dir = tempDir();
    const file = join(dir, "carlab.db");
    try {
      // Base brute ancienne (sans user_version, sans payouts.kind, sans imputations).
      const old = new DatabaseSync(file);
      old.exec(`
        CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
        CREATE TABLE mechanics (id TEXT PRIMARY KEY, name TEXT NOT NULL, rate REAL NOT NULL);
        CREATE TABLE orders (id TEXT PRIMARY KEY, date TEXT NOT NULL, plate TEXT NOT NULL DEFAULT '', vehicle TEXT NOT NULL DEFAULT '', client TEXT NOT NULL DEFAULT '', type TEXT NOT NULL DEFAULT '', price REAL NOT NULL DEFAULT 0, mech_id TEXT NOT NULL DEFAULT '', rate REAL NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'En cours', amount_paid REAL NOT NULL DEFAULT 0, paid_date TEXT);
        CREATE TABLE payouts (id TEXT PRIMARY KEY, mech_id TEXT NOT NULL DEFAULT '', appr_id TEXT NOT NULL DEFAULT '', amount REAL NOT NULL, date TEXT NOT NULL, note TEXT NOT NULL DEFAULT '');
        INSERT INTO meta (key, value) VALUES ('version', '4');
        INSERT INTO payouts (id, mech_id, appr_id, amount, date, note) VALUES ('old', 'm1', '', 500, '2026-12-01', 'Ancien');
      `);
      old.close();

      const db = openDatabase(file);
      expect((db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version).toBe(SCHEMA_VERSION);
      expect(readState(db).payouts[0].kind).toBeUndefined();
      expect(readState(db).imputations).toEqual([]);
      db.close();

      const backups = listBackups(backupsDirFor(file));
      expect(backups.some((b) => b.name.startsWith("carlab-pre-migration-"))).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("sauvegardes", () => {
  it("crée, liste, restaure et fait tourner les sauvegardes", () => {
    const dir = tempDir();
    const backups = join(dir, "backups");
    try {
      const db = openDatabase(":memory:");
      writeState(db, sample("Karim"));
      const b1 = createBackup(db, backups);
      expect(isBackupName(b1.name)).toBe(true);
      expect(b1.size).toBeGreaterThan(0);
      expect(listBackups(backups)).toHaveLength(1);

      // On modifie l'état puis on restaure la sauvegarde.
      writeState(db, sample("Mehdi"));
      expect(readState(db).mechanics[0].name).toBe("Mehdi");
      restoreBackup(db, join(backups, b1.name));
      expect(readState(db).mechanics[0].name).toBe("Karim");

      // Rotation : 2 conservées.
      createBackup(db, backups);
      createBackup(db, backups, { keep: 2 });
      expect(listBackups(backups)).toHaveLength(2);
      db.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("refuse un fichier qui n'est pas une sauvegarde CARLAB", () => {
    const dir = tempDir();
    try {
      const bad = join(dir, "bad.db");
      const other = new DatabaseSync(bad);
      other.exec("CREATE TABLE foo (a)");
      other.close();
      const db: DB = openDatabase(":memory:");
      expect(() => restoreBackup(db, bad)).toThrow(/pas une sauvegarde CARLAB/);
      db.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("API sauvegardes et front statique", () => {
  it("POST /api/backups, GET /api/backups et POST /api/backups/restore", async () => {
    const dir = tempDir();
    const backups = join(dir, "backups");
    try {
      const db = openDatabase(":memory:");
      const app = createApp(db, { backupsDir: backups });
      await app.request("/api/state", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sample("Karim")),
      });
      const created = await app.request("/api/backups", { method: "POST" });
      expect(created.status).toBe(200);
      const body = (await created.json()) as { ok: boolean; backup: { name: string } };
      expect(body.ok).toBe(true);

      const list = (await (await app.request("/api/backups")).json()) as {
        dir: string;
        backups: { name: string }[];
      };
      expect(list.dir).toBe(backups);
      expect(list.backups.map((b) => b.name)).toContain(body.backup.name);

      await app.request("/api/state", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sample("Mehdi")),
      });
      const restored = await app.request("/api/backups/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: body.backup.name }),
      });
      expect(restored.status).toBe(200);
      const state = (await (await app.request("/api/state")).json()) as AppState;
      expect(state.mechanics[0].name).toBe("Karim");

      const bad = await app.request("/api/backups/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "../evil.db" }),
      });
      expect(bad.status).toBe(400);
      db.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("sert dist/ avec fallback SPA sans casser /api", async () => {
    const dir = tempDir();
    const staticDir = join(dir, "dist");
    try {
      mkdirSync(join(staticDir, "assets"), { recursive: true });
      writeFileSync(join(staticDir, "index.html"), "<!doctype html><title>CARLAB</title>", "utf8");
      writeFileSync(join(staticDir, "assets", "app-abc.js"), "console.log('ok')", "utf8");
      const db = openDatabase(":memory:");
      const app = createApp(db, { backupsDir: join(dir, "backups"), staticDir });

      const home = await app.request("/");
      expect(home.status).toBe(200);
      expect(await home.text()).toContain("CARLAB");

      const asset = await app.request("/assets/app-abc.js");
      expect(asset.status).toBe(200);
      expect(asset.headers.get("content-type")).toContain("text/javascript");
      expect(asset.headers.get("cache-control")).toContain("immutable");

      const spa = await app.request("/historique");
      expect(spa.status).toBe(200);
      expect(await spa.text()).toContain("CARLAB");

      const missing = await app.request("/assets/missing.js");
      expect(missing.status).toBe(404);

      const health = await app.request("/api/health");
      expect(health.status).toBe(200);
      expect(await health.json()).toEqual({ ok: true, version: null });
      db.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
