import { serve } from "@hono/node-server";
import { existsSync, readFileSync } from "node:fs";
import { normalizeImport } from "../src/domain/migrate";
import { createApp } from "./app";
import { hasState, openDatabase, writeState } from "./db";

const dbPath = process.env.CARLAB_DB ?? "data/carlab.db";
const db = openDatabase(dbPath);

// Première initialisation : importe data/carlab_v1.json si présent (export de l'ancien HTML).
if (!hasState(db) && existsSync("data/carlab_v1.json")) {
  const state = normalizeImport(JSON.parse(readFileSync("data/carlab_v1.json", "utf8")));
  writeState(db, state);
  console.log(`Données importées depuis data/carlab_v1.json (${state.orders.length} ordres).`);
}

const app = createApp(db);
const port = Number(process.env.PORT ?? 3001);

serve({ fetch: app.fetch, port, hostname: "127.0.0.1" }, (info) => {
  console.log(`API CARLAB : http://127.0.0.1:${info.port} (base: ${dbPath})`);
});
