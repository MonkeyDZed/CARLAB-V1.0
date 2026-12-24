import { useMemo, useState } from "react";
import { dashboardData, resteDu } from "../../domain/dashboard";
import { today } from "../../domain/dates";
import type { OrderStatus } from "../../domain/types";
import { PaymentModal } from "../components/PaymentModal";
import { Icon, type IconName } from "../components/icons";
import { Button, Card, Empty, Kpi, StatusBadge } from "../components/ui";
import { fmt } from "../format";
import { useStore } from "../store";
import type { Tab } from "../tabs";

const formatDateLong = (iso: string) => {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
};

const ACTIONS: { tab: Tab; icon: IconName; title: string; label: string; desc: string }[] = [
  { tab: "orders", icon: "plus", title: "Nouvel ordre", label: "Nouvel ordre", desc: "Véhicule entrant à l'atelier" },
  { tab: "historique", icon: "history", title: "Encaisser un ordre", label: "Encaisser", desc: "Paiement total ou acompte" },
  { tab: "mech", icon: "team", title: "Pointer une journée", label: "Pointer", desc: "Apprenti présent aujourd'hui" },
  { tab: "cash", icon: "cash", title: "Enregistrer un versement", label: "Versement", desc: "Mécanicien ou apprenti" },
];

export function DashboardPage({ onNavigate }: { onNavigate: (tab: Tab) => void }) {
  const { state } = useStore();
  const todayISO = today();
  const d = useMemo(() => dashboardData(state, todayISO), [state, todayISO]);
  const [paying, setPaying] = useState<{ id: string; oldStatus: OrderStatus } | null>(null);

  const mechName = (id: string) => state.mechanics.find((m) => m.id === id)?.name ?? "";
  const totalOrders = state.orders.length;

  return (
    <>
      <header className="dash-hero">
        <div>
          <p className="eyebrow">Atelier · {formatDateLong(todayISO)}</p>
          <h1>Tableau de bord</h1>
          <p className="mu dash-sub">Vue d'ensemble de l'activité, des encaissements et de ce que tu dois.</p>
        </div>
        <Button variant="primary" onClick={() => onNavigate("orders")}>
          <Icon name="plus" className="icon" />
          Nouvel ordre
        </Button>
      </header>

      {!totalOrders ? (
        <Card>
          <Empty>
            Aucun ordre pour le moment. Crée ton premier ordre de réparation pour voir apparaître les chiffres de
            l'atelier.
          </Empty>
          <div className="row">
            <Button variant="primary" onClick={() => onNavigate("orders")}>
              Créer un ordre
            </Button>
          </div>
        </Card>
      ) : (
        <>
          {d.impayesAnciens > 0 && (
            <div className="alert" role="status">
              <Icon name="alert" className="icon" />
              <span>
                <b>{d.impayesAnciens}</b> ordre{d.impayesAnciens > 1 ? "s" : ""} non soldé
                {d.impayesAnciens > 1 ? "s" : ""} depuis plus de 7 jours.
              </span>
              <button type="button" className="lnk" onClick={() => onNavigate("historique")}>
                Voir l'historique
              </button>
            </div>
          )}

          <div className="kpis">
            <Kpi
              label="Encaissé aujourd'hui"
              value={fmt(d.encaisseToday)}
              sub={`${d.nbEncaissementsToday} encaissement${d.nbEncaissementsToday > 1 ? "s" : ""}`}
              tone="ok"
            />
            <Kpi
              label="CA facturé ce mois"
              value={fmt(d.caMonth)}
              sub={`${d.nbOrdresMonth} ordre${d.nbOrdresMonth > 1 ? "s" : ""} ce mois`}
            />
            <Kpi
              label="Reste atelier ce mois"
              value={fmt(d.resteAtelierMonth)}
              sub="encaissé − commissions − salaires"
              big
            />
            <Kpi
              label="À encaisser (total)"
              value={fmt(d.aEncaisser)}
              sub={`${d.nbNonSoldes} ordre${d.nbNonSoldes > 1 ? "s" : ""} non soldé${d.nbNonSoldes > 1 ? "s" : ""}`}
              tone={d.aEncaisser > 0 ? "warn" : undefined}
            />
            <Kpi
              label="Dû aux mécaniciens"
              value={fmt(d.duMecanos)}
              sub={`${state.mechanics.length} mécanicien${state.mechanics.length > 1 ? "s" : ""}`}
            />
            <Kpi
              label="Dû aux apprentis"
              value={fmt(d.duApprentis)}
              sub={`${state.apprentices.length} apprenti${state.apprentices.length > 1 ? "s" : ""}`}
            />
            <Kpi
              label="Avances à récupérer"
              value={fmt(d.avancesTotal)}
              sub={
                d.avancesTotal > 0
                  ? `${fmt(d.avancesMecanos)} mécaniciens · ${fmt(d.avancesApprentis)} apprentis`
                  : "aucun acompte en cours"
              }
              tone={d.avancesTotal > 0 ? "warn" : undefined}
            />
            <Kpi
              label="Trésorerie disponible ce mois"
              value={fmt(d.tresorerieDispoMonth)}
              sub="encaissé − versements & acomptes"
              tone={d.tresorerieDispoMonth < 0 ? "warn" : undefined}
            />
          </div>

          <div className="dash-actions">
            {ACTIONS.map((a) => (
              <button
                key={a.tab + a.title}
                type="button"
                className="action-card"
                title={a.desc}
                onClick={() => onNavigate(a.tab)}
              >
                <span className="action-icon">
                  <Icon name={a.icon} className="icon" />
                </span>
                <span className="action-text">
                  <b>{a.label}</b>
                </span>
              </button>
            ))}
          </div>

          <div className="dash-grid">
            <Card
              title="À encaisser en priorité"
              actions={
                <button type="button" className="lnk" onClick={() => onNavigate("historique")}>
                  Tout voir
                </button>
              }
            >
              {d.aRelancer.length ? (
                <ul className="dash-list">
                  {d.aRelancer.map((o) => (
                    <li key={o.id}>
                      <div className="dash-item-main">
                        <b>{o.vehicle || o.plate || "Véhicule"}</b>
                        <small className="mu">
                          {o.date}
                          {o.client ? ` · ${o.client}` : ""}
                          {o.plate && o.vehicle ? ` · ${o.plate}` : ""}
                        </small>
                      </div>
                      <div className="dash-item-side">
                        <span className="n wa">
                          <b>{fmt(resteDu(o))}</b>
                        </span>
                        <button
                          type="button"
                          className="lnk pri"
                          onClick={() => setPaying({ id: o.id, oldStatus: o.status })}
                        >
                          Payer
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>Aucun impayé : tous les ordres sont soldés.</Empty>
              )}
            </Card>

            <Card
              title="Derniers ordres"
              actions={
                <button type="button" className="lnk" onClick={() => onNavigate("historique")}>
                  Tout voir
                </button>
              }
            >
              <ul className="dash-list">
                {d.derniers.map((o) => {
                  const m = mechName(o.mechId);
                  return (
                    <li key={o.id}>
                      <div className="dash-item-main">
                        <b>{o.vehicle || o.plate || "Véhicule"}</b>
                        <small className="mu">
                          {o.date}
                          {o.client ? ` · ${o.client}` : ""}
                          {m ? ` · ${m}` : ""}
                        </small>
                      </div>
                      <div className="dash-item-side">
                        <span className="n">{fmt(o.price)}</span>
                        <StatusBadge status={o.status} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Card>
          </div>
        </>
      )}

      <PaymentModal
        key={paying?.id ?? "none"}
        orderId={paying?.id ?? null}
        oldStatus={paying?.oldStatus ?? null}
        onClose={() => setPaying(null)}
      />
    </>
  );
}
