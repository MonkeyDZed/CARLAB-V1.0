import { backfillFromOrders } from "./registry";
import { DATA_VERSION, emptyState, type AppState } from "./types";

/** Sérialisation identique à l'export/backup de l'app HTML (indentation 1). */
export const serializeState = (s: AppState): string => JSON.stringify(s, null, 1);

export function parseStored(raw: string | null): Partial<AppState> | null {
  if (raw === null) return null;
  try {
    return JSON.parse(raw) as Partial<AppState>;
  } catch {
    return null;
  }
}

/** Rétro-compatibilité des ordres/collections anciens (champs ajoutés après coup). */
export function normalizeOrders(s: AppState): void {
  s.orders.forEach((o) => {
    if (o.amountPaid === undefined) o.amountPaid = 0;
    if (o.rate === undefined) o.rate = 0;
  });
  if (!Array.isArray(s.payouts)) s.payouts = [];
  if (!Array.isArray(s.imputations)) s.imputations = [];
}

export interface LoadResult {
  state: AppState;
  migrated: boolean;
  version: string;
}

/**
 * Chargement identique au bloc de démarrage du HTML :
 * - données stockées fusionnées avec les défauts
 * - premier lancement : seed
 * - marqueur de version différent : backfill clients/véhicules puis re-persist
 * Jamais de reset des données utilisateur.
 */
export function loadState(opts: {
  raw: string | null;
  storedVer: string | null;
  seed?: AppState;
}): LoadResult {
  let state = emptyState();
  const parsed = parseStored(opts.raw);
  if (parsed) state = Object.assign(state, parsed);

  if (opts.raw === null) {
    if (opts.seed) state = Object.assign(emptyState(), opts.seed);
    normalizeOrders(state);
    return { state, migrated: false, version: DATA_VERSION };
  }

  normalizeOrders(state);
  let migrated = false;
  if (opts.storedVer !== DATA_VERSION) {
    backfillFromOrders(state);
    migrated = true;
  }
  return { state, migrated, version: DATA_VERSION };
}

/**
 * Import d'une sauvegarde JSON (même logique que l'input #imp du HTML) :
 * clients/véhicules manquants ou invalides → backfill depuis les ordres.
 */
export function normalizeImport(d: unknown): AppState {
  const data = d as Partial<AppState> | null;
  if (!data || !Array.isArray(data.orders) || !Array.isArray(data.mechanics)) {
    throw new Error("Fichier de sauvegarde invalide.");
  }
  const state: AppState = Object.assign(emptyState(), data, {
    clients: Array.isArray(data.clients) ? data.clients : [],
    vehicles: Array.isArray(data.vehicles) ? data.vehicles : [],
    imputations: Array.isArray(data.imputations) ? data.imputations : [],
  });
  if (!Array.isArray(data.clients) || !Array.isArray(data.vehicles)) {
    backfillFromOrders(state);
  }
  normalizeOrders(state);
  return state;
}
