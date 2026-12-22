import type { AppState, Order } from "./types";

export type IdGen = () => string;

export const defaultIdGen: IdGen = () => Math.random().toString(36).slice(2, 9);

/** Normalisation des noms clients/modèles : trim, minuscules, espaces compactés. */
export const norm = (s?: string | null): string =>
  String(s ?? "").trim().toLowerCase().replace(/\s+/g, " ");

/** Normalisation des immatriculations : majuscules, sans espaces ni tirets. */
export const nplate = (s?: string | null): string =>
  String(s ?? "").replace(/[\s-]/g, "").toUpperCase();

/** Ajoute le client s'il n'existe pas (matching normalisé), retourne son id. */
export function upsertClient(s: AppState, name: string, gen: IdGen = defaultIdGen): string {
  const n = norm(name);
  if (!n) return "";
  const existing = s.clients.find((c) => norm(c.name) === n);
  if (existing) return existing.id;
  const c = { id: gen(), name: String(name).trim(), phone: "" };
  s.clients.push(c);
  return c.id;
}

/**
 * Ajoute le véhicule s'il n'existe pas. La plaque est la clé forte ;
 * à défaut, le modèle. Première inscription gagnante (modèle/client jamais écrasés).
 */
export function upsertVehicle(
  s: AppState,
  plate: string,
  model: string,
  clientId: string,
  gen: IdGen = defaultIdGen
): string {
  const np = nplate(plate);
  if (np) {
    let v = s.vehicles.find((x) => nplate(x.plate) === np);
    if (!v) {
      v = { id: gen(), plate: String(plate).trim(), model: "", clientId: "" };
      s.vehicles.push(v);
    }
    if (model && !v.model) v.model = String(model).trim();
    if (clientId && !v.clientId) v.clientId = clientId;
    return v.id;
  }
  if (norm(model)) {
    let v = s.vehicles.find((x) => !nplate(x.plate) && norm(x.model) === norm(model));
    if (!v) {
      v = { id: gen(), plate: "", model: String(model).trim(), clientId: clientId || "" };
      s.vehicles.push(v);
    } else if (clientId && !v.clientId) {
      v.clientId = clientId;
    }
    return v.id;
  }
  return "";
}

/** Remplit clients/véhicules depuis les ordres existants (migration, import). */
export function backfillFromOrders(s: AppState, gen: IdGen = defaultIdGen): void {
  s.orders
    .slice()
    .sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")))
    .forEach((o) => {
      upsertVehicle(s, o.plate, o.vehicle, upsertClient(s, o.client, gen), gen);
    });
}

/**
 * Maintien du répertoire après création/édition d'un ordre.
 * Renomme une entrée orpheline si l'ancien nom n'est plus utilisé par aucun ordre.
 */
export function syncFromOrder(
  s: AppState,
  o: Order,
  prev?: { client: string; plate: string } | null,
  gen: IdGen = defaultIdGen
): void {
  if (prev) {
    if (norm(prev.client) && norm(prev.client) !== norm(o.client)) {
      const c = s.clients.find((x) => norm(x.name) === norm(prev.client));
      if (c && norm(o.client) && !s.orders.some((x) => norm(x.client) === norm(prev.client))) {
        c.name = String(o.client).trim();
      }
    }
    if (nplate(prev.plate) && nplate(prev.plate) !== nplate(o.plate)) {
      const v = s.vehicles.find((x) => nplate(x.plate) === nplate(prev.plate));
      if (v && nplate(o.plate) && !s.orders.some((x) => nplate(x.plate) === nplate(prev.plate))) {
        v.plate = String(o.plate).trim();
      }
    }
  }
  upsertVehicle(s, o.plate, o.vehicle, upsertClient(s, o.client, gen), gen);
}
