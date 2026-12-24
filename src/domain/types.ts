/**
 * Types et constantes du domaine CARLAB.
 * Extraits de carlab-atelier.html (branche Dev-V2) sans changer la logique.
 */

export const STATUSES = ["En cours", "Terminé", "Payé", "Partiellement payé"] as const;
export type OrderStatus = (typeof STATUSES)[number];

/** Version du schéma de données (ne jamais reset les données utilisateur). */
export const DATA_VERSION = "4";

/** Clé localStorage historique (gardée pour l'import direct de l'ancien HTML). */
export const STORAGE_KEY = "carlab_v1";

export interface Order {
  id: string;
  date: string;
  plate: string;
  vehicle: string;
  client: string;
  type: string;
  price: number;
  mechId: string;
  rate: number;
  status: OrderStatus;
  amountPaid: number;
  /** Date d'encaissement (utilisée par la trésorerie si renseignée). */
  paidDate?: string;
}

export interface Mechanic {
  id: string;
  name: string;
  rate: number;
}

export interface Apprentice {
  id: string;
  name: string;
  daily: number;
  mechId: string;
}

export type PayoutKind = "versement" | "acompte";

export interface Payout {
  id: string;
  mechId?: string;
  apprId?: string;
  amount: number;
  date: string;
  note: string;
  /** "acompte" = avance versée avant commissions/salaire ; absent = "versement". */
  kind?: PayoutKind;
}

/**
 * Imputation d'une partie de l'acompte sur une commission (ou un salaire) acquise.
 * Écriture comptable (pas de flux de caisse) : réduit l'avance restante et ce qui reste à payer.
 * L'imputation n'est jamais automatique : elle est toujours saisie par l'utilisateur.
 */
export interface Imputation {
  id: string;
  mechId: string;
  apprId: string;
  /** Ordre dont la commission a servi à l'imputation ("" si imputation manuelle). */
  orderId: string;
  amount: number;
  date: string;
}

export interface Day {
  id: string;
  apprId: string;
  date: string;
  rate: number;
  /** Mécanicien avec qui l'apprenti a travaillé (information seulement, sans effet sur la paie). */
  mechId: string;
  /**
   * @deprecated Ancienne part mécanico-apprentie (50 % du tarif jour).
   * Conservée pour la compatibilité des sauvegardes, mais IGNORÉE dans tous les calculs :
   * l'apprenti est payé à 100 % par l'atelier.
   */
  mechPart: number;
}

export interface Client {
  id: string;
  name: string;
  phone: string;
}

export interface Vehicle {
  id: string;
  plate: string;
  model: string;
  clientId: string;
}

export interface AppState {
  mechanics: Mechanic[];
  orders: Order[];
  payouts: Payout[];
  imputations: Imputation[];
  apprentices: Apprentice[];
  days: Day[];
  clients: Client[];
  vehicles: Vehicle[];
}

export const emptyState = (): AppState => ({
  mechanics: [],
  orders: [],
  payouts: [],
  imputations: [],
  apprentices: [],
  days: [],
  clients: [],
  vehicles: [],
});
