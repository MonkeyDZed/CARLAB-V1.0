import { useMemo, useState } from "react";
import type { ChartConfiguration } from "chart.js/auto";
import { today } from "../../domain/dates";
import { clientsData, commissionsData, dailyData, productivityData } from "../../domain/stats";
import { ChartCanvas } from "../components/charts";
import { Card } from "../components/ui";
import { fmt, kfmt } from "../format";
import { useStore } from "../store";

const grid = { color: "rgba(56,56,65,0.35)" };
const yDA = {
  ticks: { precision: 0, maxTicksLimit: 8, callback: (v: string | number) => kfmt(Number(v)) },
  grid,
};

export function StatsPage() {
  const { state } = useStore();
  const [month, setMonth] = useState(today().slice(0, 7));
  const todayISO = today();

  const dd = useMemo(() => dailyData(state, month, todayISO), [state, month, todayISO]);
  const cd = useMemo(() => commissionsData(state), [state]);
  const pd = useMemo(() => productivityData(state), [state]);
  const cl = useMemo(() => clientsData(state), [state]);

  const evolution: ChartConfiguration = {
    type: "bar",
    data: {
      labels: dd.labels,
      datasets: [
        { label: "CA facturé", data: dd.facture, backgroundColor: "rgba(224,164,58,0.5)", borderColor: "#e0a43a", borderWidth: 1 },
        { label: "Encaissé", data: dd.encaisse, type: "line", borderColor: "#4fbf8a", backgroundColor: "#4fbf8a", tension: 0.3, pointRadius: 3 },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: "bottom" } },
      scales: { x: { grid }, y: yDA },
    },
  };

  const commissions: ChartConfiguration = {
    type: "bar",
    data: {
      labels: cd.labels,
      datasets: [
        { label: "Versé", data: cd.versee, backgroundColor: "#4fbf8a", stack: "commission" },
        { label: "Imputé sur acompte", data: cd.imputee, backgroundColor: "#5b8cff", stack: "commission" },
        { label: "Reste à payer", data: cd.reste, backgroundColor: "#e0a43a", stack: "commission" },
        { label: "Acompte en cours (hors commission)", data: cd.acompte, backgroundColor: "#d92d2d", stack: "acompte" },
      ],
    },
    options: {
      indexAxis: "y",
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: "bottom" } },
      scales: {
        x: { stacked: true, ticks: { precision: 0, maxTicksLimit: 8, callback: (v: string | number) => kfmt(Number(v)) }, grid },
        y: { stacked: true, grid: { display: false } },
      },
    },
  };

  const productivite: ChartConfiguration = {
    type: "bar",
    data: {
      labels: pd.labels,
      datasets: [
        { label: "CA généré", data: pd.ca, backgroundColor: "#5b8cff" },
        { label: "Marge (CA − commission)", data: pd.marge, backgroundColor: "#2fb6c4" },
        { label: "Nb ordres", data: pd.nb, type: "line", borderColor: "#e0a43a", backgroundColor: "#e0a43a", yAxisID: "y1", pointRadius: 3, tension: 0.3 },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: "bottom" } },
      scales: { x: { grid: { display: false } }, y: yDA, y1: { position: "right", grid: { display: false }, ticks: { precision: 0 } } },
    },
  };

  const topClients: ChartConfiguration = {
    type: "bar",
    data: { labels: cl.labels, datasets: [{ label: "CA", data: cl.ca, backgroundColor: "#d92d2d" }] },
    options: {
      indexAxis: "y",
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: { x: { ticks: { precision: 0, maxTicksLimit: 8, callback: (v: string | number) => kfmt(Number(v)) }, grid }, y: { grid: { display: false } } },
    },
  };

  const fidelite: ChartConfiguration<"doughnut"> = {
    type: "doughnut",
    data: {
      labels: ["Clients récurrents (≥2 ordres)", "Clients à 1 ordre"],
      datasets: [{ data: [cl.recurrent, cl.ponctuel], backgroundColor: ["#4fbf8a", "#6a8aa0"], borderColor: "#16161a", borderWidth: 2 }],
    },
    options: { responsive: true, maintainAspectRatio: false, cutout: "62%", plugins: { legend: { position: "bottom" } } },
  };

  if (!state.orders.length) {
    return (
      <>
        <h1>Statistiques</h1>
        <div className="empty">Aucune donnée à afficher — enregistre des ordres pour voir tes statistiques.</div>
      </>
    );
  }

  return (
    <>
      <h1>Statistiques</h1>
      <div className="stats-grid">
        <Card
          title="Évolution par jour"
          actions={<input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />}
        >
          <ChartCanvas config={evolution} />
        </Card>
        {state.mechanics.length > 0 && (
          <>
            <Card title="Commissions par mécanicien">
              <ChartCanvas config={commissions} />
            </Card>
            <Card title="Productivité par mécanicien">
              <ChartCanvas config={productivite} />
            </Card>
          </>
        )}
        <Card title={<>Top clients <span className="mu small">(depuis le début)</span></>}>
          <ChartCanvas config={topClients} />
        </Card>
        <Card title="Fidélité client">
          <ChartCanvas config={fidelite} />
        </Card>
      </div>
      <p className="mu">
        Total facturé : {fmt(state.orders.reduce((a, o) => a + (o.price || 0), 0))} sur {state.orders.length} ordres.
      </p>
    </>
  );
}
