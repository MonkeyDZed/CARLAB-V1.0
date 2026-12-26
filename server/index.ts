import { serve } from "@hono/node-server";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { normalizeImport } from "../src/domain/migrate";
import { backfillFromOrders } from "../src/domain/registry";
import { SEED_DATA } from "../src/domain/seed";
import { DATA_VERSION, emptyState, type AppState } from "../src/domain/types";
import { createApp } from "./app";
import { createBackup } from "./backup";
import { hasState, openDatabase, writeState, type DB } from "./db";
import { acquireInstanceLock, type InstanceLock } from "./lock";
import { backupsDirFor, migrateLegacyDatabase, resolveDbPath } from "./paths";

const dbPath = resolveDbPath();
const backupsDir = backupsDirFor(dbPath);

// Verrou d'instance unique (sauf besoin explicite de lancer sans verrou).
let lock: InstanceLock | null = null;
if (process.env.CARLAB_NO_LOCK !== "1") {
  lock = acquireInstanceLock(dirname(dbPath));
}

// Reprise automatique de l'ancienne base locale du dépôt (premier lancement après mise à jour).
const legacyDb = resolve("data/carlab.db");
if (migrateLegacyDatabase(dbPath, legacyDb)) {
  console.log(`Base locale reprise : ${legacyDb} → ${dbPath}`);
}

const db: DB = openDatabase(dbPath, { backupsDir });

// Première initialisation (équivalent de la première visite du HTML) :
// - importe data/carlab_v1.json si présent (export de l'ancien HTML),
// - sinon charge le jeu de démonstration SEED_DATA.
if (!hasState(db)) {
  if (existsSync("data/carlab_v1.json")) {
    const state = normalizeImport(JSON.parse(readFileSync("data/carlab_v1.json", "utf8")));
    writeState(db, state);
    console.log(`Données importées depuis data/carlab_v1.json (${state.orders.length} ordres).`);
  } else {
    const seeded: AppState = Object.assign(emptyState(), SEED_DATA);
    // Comme la première visite du HTML : le répertoire est alimenté depuis les ordres.
    backfillFromOrders(seeded);
    writeState(db, seeded);
    console.log(
      `Base initialisée avec le jeu de démonstration (${seeded.orders.length} ordres, ` +
        `${seeded.clients.length} clients, ${seeded.vehicles.length} véhicules, v${DATA_VERSION}).`
    );
  }
}

function safeBackup(reason: string): void {
  try {
    const b = createBackup(db, backupsDir);
    console.log(`Sauvegarde (${reason}) : ${join(backupsDir, b.name)}`);
  } catch (e) {
    console.error(`Échec de la sauvegarde (${reason}) : ${(e as Error).message}`);
  }
}

// Sauvegarde au démarrage puis toutes les 6 heures (rotation : 30 dernières).
safeBackup("démarrage");
const backupTimer = setInterval(() => safeBackup("périodique"), 6 * 60 * 60 * 1000);
backupTimer.unref?.();

// `dist/` à côté du serveur compilé (release Windows) ou à la racine du dépôt (tsx server/index.ts).
const here = dirname(fileURLToPath(import.meta.url));
const staticCandidates = [resolve("dist"), resolve(here, "dist"), resolve(here, "..", "dist")];
const staticDir = staticCandidates.find((d) => existsSync(join(d, "index.html"))) ?? staticCandidates[0];
const app = createApp(db, {
  backupsDir,
  staticDir: existsSync(join(staticDir, "index.html")) ? staticDir : undefined,
});
const port = Number(process.env.PORT ?? 3001);

const server = serve({ fetch: app.fetch, port, hostname: "127.0.0.1" }, (info) => {
  console.log(`CARLAB Atelier : http://127.0.0.1:${info.port}`);
  console.log(`Base SQLite : ${dbPath}`);
  console.log(`Sauvegardes : ${backupsDir}`);
  if (!existsSync(join(staticDir, "index.html"))) {
    console.log("Front non construit (dist/ absent) : lance `npm run build` ou utilise `npm run dev`.");
  }
});

let shuttingDown = false;
function shutdown(signal: string): void {
  if (shuttingDown) return;
  shuttingDown = true;
  clearInterval(backupTimer);
  console.log(`Arrêt (${signal})…`);
  const finish = () => {
    try {
      db.close();
    } catch {
      // Déjà fermée.
    }
    lock?.release();
    process.exit(0);
  };
  const force = setTimeout(finish, 3000);
  force.unref?.();
  server.close(finish);
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("exit", () => lock?.release());
