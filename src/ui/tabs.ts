import type { IconName } from "./components/icons";

export type Tab = "dashboard" | "orders" | "historique" | "mech" | "repertoire" | "cash" | "stats";

export const TABS: { key: Tab; label: string; icon: IconName }[] = [
  { key: "dashboard", label: "Tableau de bord", icon: "dashboard" },
  { key: "orders", label: "Ordres de réparation", icon: "orders" },
  { key: "historique", label: "Historique", icon: "history" },
  { key: "mech", label: "Équipe", icon: "team" },
  { key: "repertoire", label: "Répertoire", icon: "directory" },
  { key: "cash", label: "Trésorerie", icon: "cash" },
  { key: "stats", label: "Statistiques", icon: "stats" },
];

export const STATUS_BADGE: Record<string, string> = {
  "Payé": "badge ok",
  "Partiellement payé": "badge warn",
  "En cours": "badge info",
  "Terminé": "badge neutral",
};
