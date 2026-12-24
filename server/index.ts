import { serve } from "@hono/node-server";
import { existsSync, readFileSync } from "node:fs";
import { normalizeImport } from "../src/domain/migrate";
import { backfillFromOrders } from "../src/domain/registry";
import { SEED_DATA } from "../src/domain/seed";
import { DATA_VERSION, emptyState, type AppState } from "../src/domain/types";
import { createApp } from "./app";
import { hasState, openDatabase, writeState } from "./db";

const dbPath = process.env.CARLAB_DB ?? "data/carlab.db";
const db = openDatabase(dbPath);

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

const app = createApp(db);
const port = Number(process.env.PORT ?? 3001);

serve({ fetch: app.fetch, port, hostname: "127.0.0.1" }, (info) => {
  console.log(`API CARLAB : http://127.0.0.1:${info.port} (base: ${dbPath})`);
});
