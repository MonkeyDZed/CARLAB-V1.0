import { readFileSync } from "node:fs";
import { normalizeImport } from "../src/domain/migrate";
import { openDatabase, writeState } from "./db";
import { resolveDbPath } from "./paths";

const file = process.argv[2];
if (!file) {
  console.error("Usage: npm run import -- <sauvegarde.json>");
  process.exit(1);
}

const dbPath = resolveDbPath();
const db = openDatabase(dbPath);
const state = normalizeImport(JSON.parse(readFileSync(file, "utf8")));
writeState(db, state);
console.log(`Import OK dans ${dbPath} : ${state.orders.length} ordres, ${state.mechanics.length} mécaniciens, ` +
    `${state.apprentices.length} apprentis, ${state.payouts.length} versements, ` +
    `${state.days.length} journées, ${state.clients.length} clients, ${state.vehicles.length} véhicules.`
);
