import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import type { AppState, OrderStatus } from "../src/domain/types";
import { DATA_VERSION, emptyState } from "../src/domain/types";
import { backupsDirFor } from "./paths";

export type DB = DatabaseSync;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS mechanics (id TEXT PRIMARY KEY, name TEXT NOT NULL, rate REAL NOT NULL);
CREATE TABLE IF NOT EXISTS apprentices (id TEXT PRIMARY KEY, name TEXT NOT NULL, daily REAL NOT NULL, mech_id TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, date TEXT NOT NULL, plate TEXT NOT NULL DEFAULT '', vehicle TEXT NOT NULL DEFAULT '', client TEXT NOT NULL DEFAULT '', type TEXT NOT NULL DEFAULT '', price REAL NOT NULL DEFAULT 0, mech_id TEXT NOT NULL DEFAULT '', rate REAL NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'En cours', amount_paid REAL NOT NULL DEFAULT 0, paid_date TEXT);
CREATE TABLE IF NOT EXISTS payouts (id TEXT PRIMARY KEY, mech_id TEXT NOT NULL DEFAULT '', appr_id TEXT NOT NULL DEFAULT '', amount REAL NOT NULL, date TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL DEFAULT 'versement');
CREATE TABLE IF NOT EXISTS imputations (id TEXT PRIMARY KEY, mech_id TEXT NOT NULL DEFAULT '', appr_id TEXT NOT NULL DEFAULT '', order_id TEXT NOT NULL DEFAULT '', amount REAL NOT NULL, date TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS days (id TEXT PRIMARY KEY, appr_id TEXT NOT NULL, date TEXT NOT NULL, rate REAL NOT NULL, mech_id TEXT NOT NULL DEFAULT '', mech_part REAL NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS clients (id TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS vehicles (id TEXT PRIMARY KEY, plate TEXT NOT NULL DEFAULT '', model TEXT NOT NULL DEFAULT '', client_id TEXT NOT NULL DEFAULT '');
`;

/** Version de structure SQLite (PRAGMA user_version), distincte de DATA_VERSION (format JSON). */
export const SCHEMA_VERSION = 1;

interface Migration {
  version: number;
  description: string;
  up: (db: DB) => void;
}

const MIGRATIONS: Migration[] = [
  {
    version: 1,
    description: "schéma complet (dont acomptes: payouts.kind et table imputations)",
    up: (db) => {
      db.exec(SCHEMA);
      // Bases créées avant l'ajout de `kind` : la table existe déjà sans la colonne.
      const payoutCols = db.prepare("PRAGMA table_info(payouts)").all() as unknown as { name: string }[];
      if (!payoutCols.some((c) => c.name === "kind")) {
        db.exec("ALTER TABLE payouts ADD COLUMN kind TEXT NOT NULL DEFAULT 'versement'");
      }
    },
  },
];

const COLLECTIONS = ["mechanics", "apprentices", "orders", "payouts", "imputations", "days", "clients", "vehicles"] as const;

export interface OpenOptions {
  /** Dossier des sauvegardes (par défaut: <dossier de la base>/backups). */
  backupsDir?: string;
  /** Désactive le contrôle d'intégrité au démarrage (tests uniquement). */
  skipIntegrityCheck?: boolean;
}

export function openDatabase(path: string, options: OpenOptions = {}): DB {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec("PRAGMA busy_timeout = 5000;");
  if (path !== ":memory:") {
    db.exec("PRAGMA journal_mode = WAL;");
    db.exec("PRAGMA synchronous = NORMAL;");
  }
  migrate(db, path, options);
  if (!options.skipIntegrityCheck) {
    const check = checkIntegrity(db);
    if (!check.ok) {
      db.close();
      throw new Error(`Base SQLite corrompue : ${check.messages.join(" ; ")}`);
    }
  }
  return db;
}

function hasUserTables(db: DB): boolean {
  const row = db
    .prepare("SELECT count(*) AS n FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
    .get() as { n: number };
  return row.n > 0;
}

function migrate(db: DB, path: string, options: OpenOptions): void {
  const current = (db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version;
  if (current >= SCHEMA_VERSION) return;

  // Base existante (ancienne version sans user_version) : sauvegarde avant toute migration.
  if (current === 0 && path !== ":memory:" && hasUserTables(db)) {
    const dir = options.backupsDir ?? backupsDirFor(path);
    const target = join(dir, `carlab-pre-migration-${new Date().toISOString().replace(/[:.]/g, "-")}.db`);
    try {
      vacuumInto(db, target);
    } catch (e) {
      throw new Error(`Sauvegarde préalable à la migration impossible (${target}) : ${(e as Error).message}`);
    }
  }

  for (const migration of MIGRATIONS) {
    if (migration.version <= current) continue;
    db.exec("BEGIN");
    try {
      migration.up(db);
      db.exec(`PRAGMA user_version = ${migration.version}`);
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
}

/** Contrôle d'intégrité SQLite (PRAGMA integrity_check). */
export function checkIntegrity(db: DB): { ok: boolean; messages: string[] } {
  const rows = db.prepare("PRAGMA integrity_check").all() as unknown as Record<string, string>[];
  const messages = rows.map((r) => String(Object.values(r)[0] ?? ""));
  return { ok: messages.length === 1 && messages[0] === "ok", messages };
}

/** Copie cohérente de la base vers un fichier (échappe les apostrophes du chemin). */
export function vacuumInto(db: DB, targetPath: string): void {
  mkdirSync(dirname(targetPath), { recursive: true });
  db.exec(`VACUUM INTO '${targetPath.replace(/'/g, "''")}'`);
}

export function getMeta(db: DB, key: string): string | null {
  const row = db.prepare("SELECT value FROM meta WHERE key = ?").get(key) as { value: string } | undefined;
  return row ? row.value : null;
}

export function setMeta(db: DB, key: string, value: string): void {
  db.prepare("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, value);
}

/** La base contient-elle déjà un état (≠ base vierge) ? */
export const hasState = (db: DB): boolean => getMeta(db, "version") !== null;

interface OrderRow {
  id: string; date: string; plate: string; vehicle: string; client: string; type: string;
  price: number; mechId: string; rate: number; status: string; amountPaid: number; paidDate: string | null;
}

export function readState(db: DB): AppState {
  const s = emptyState();
  s.mechanics = db.prepare("SELECT id, name, rate FROM mechanics").all() as unknown as AppState["mechanics"];
  s.apprentices = db.prepare("SELECT id, name, daily, mech_id AS mechId FROM apprentices").all() as unknown as AppState["apprentices"];
  s.orders = (db.prepare("SELECT id, date, plate, vehicle, client, type, price, mech_id AS mechId, rate, status, amount_paid AS amountPaid, paid_date AS paidDate FROM orders").all() as unknown as OrderRow[]).map((r) => ({
    ...r,
    status: r.status as OrderStatus,
    paidDate: r.paidDate ?? undefined,
  }));
  s.payouts = (
    db
      .prepare("SELECT id, mech_id AS mechId, appr_id AS apprId, amount, date, note, kind FROM payouts")
      .all() as unknown as {
      id: string;
      mechId: string;
      apprId: string;
      amount: number;
      date: string;
      note: string;
      kind: string;
    }[]
  ).map((r) => {
    const p: (typeof s.payouts)[number] = {
      id: r.id,
      mechId: r.mechId,
      apprId: r.apprId,
      amount: r.amount,
      date: r.date,
      note: r.note,
    };
    if (r.kind === "acompte") p.kind = "acompte";
    return p;
  });
  s.imputations = db
    .prepare("SELECT id, mech_id AS mechId, appr_id AS apprId, order_id AS orderId, amount, date FROM imputations")
    .all() as unknown as AppState["imputations"];
  s.days = db.prepare("SELECT id, appr_id AS apprId, date, rate, mech_id AS mechId, mech_part AS mechPart FROM days").all() as unknown as AppState["days"];
  s.clients = db.prepare("SELECT id, name, phone FROM clients").all() as unknown as AppState["clients"];
  s.vehicles = db.prepare("SELECT id, plate, model, client_id AS clientId FROM vehicles").all() as unknown as AppState["vehicles"];
  return s;
}

/** Remplace tout l'état dans une transaction (tout ou rien). */
export function writeState(db: DB, s: AppState): void {
  db.exec("BEGIN");
  try {
    for (const t of COLLECTIONS) db.exec(`DELETE FROM ${t}`);

    const mech = db.prepare("INSERT INTO mechanics (id, name, rate) VALUES (?, ?, ?)");
    for (const m of s.mechanics) mech.run(m.id, m.name, m.rate);

    const appr = db.prepare("INSERT INTO apprentices (id, name, daily, mech_id) VALUES (?, ?, ?, ?)");
    for (const a of s.apprentices) appr.run(a.id, a.name, a.daily, a.mechId);

    const ord = db.prepare("INSERT INTO orders (id, date, plate, vehicle, client, type, price, mech_id, rate, status, amount_paid, paid_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
    for (const o of s.orders) ord.run(o.id, o.date, o.plate, o.vehicle, o.client, o.type, o.price, o.mechId, o.rate, o.status, o.amountPaid, o.paidDate ?? null);

    const pay = db.prepare("INSERT INTO payouts (id, mech_id, appr_id, amount, date, note, kind) VALUES (?, ?, ?, ?, ?, ?, ?)");
    for (const p of s.payouts) pay.run(p.id, p.mechId ?? "", p.apprId ?? "", p.amount, p.date, p.note, p.kind ?? "versement");

    const imp = db.prepare("INSERT INTO imputations (id, mech_id, appr_id, order_id, amount, date) VALUES (?, ?, ?, ?, ?, ?)");
    for (const i of s.imputations) imp.run(i.id, i.mechId ?? "", i.apprId ?? "", i.orderId ?? "", i.amount, i.date);

    const day = db.prepare("INSERT INTO days (id, appr_id, date, rate, mech_id, mech_part) VALUES (?, ?, ?, ?, ?, ?)");
    for (const d of s.days) day.run(d.id, d.apprId, d.date, d.rate, d.mechId, d.mechPart);

    const cli = db.prepare("INSERT INTO clients (id, name, phone) VALUES (?, ?, ?)");
    for (const c of s.clients) cli.run(c.id, c.name, c.phone);

    const veh = db.prepare("INSERT INTO vehicles (id, plate, model, client_id) VALUES (?, ?, ?, ?)");
    for (const v of s.vehicles) veh.run(v.id, v.plate, v.model, v.clientId);

    setMeta(db, "version", DATA_VERSION);
    setMeta(db, "updated_at", new Date().toISOString());
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
