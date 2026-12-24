import { useRef, useState } from "react";
import { normalizeImport } from "./domain/migrate";
import { emptyState } from "./domain/types";
import { exportUrl } from "./ui/api";
import { CashPage } from "./ui/pages/CashPage";
import { DirectoryPage } from "./ui/pages/DirectoryPage";
import { HistoryPage } from "./ui/pages/HistoryPage";
import { OrdersPage } from "./ui/pages/OrdersPage";
import { StatsPage } from "./ui/pages/StatsPage";
import { TeamPage } from "./ui/pages/TeamPage";
import { StoreProvider, useStore } from "./ui/store";

type Tab = "orders" | "historique" | "mech" | "repertoire" | "cash" | "stats";

const TABS: { key: Tab; label: string }[] = [
  { key: "orders", label: "Ordres de réparation" },
  { key: "historique", label: "Historique" },
  { key: "mech", label: "Équipe" },
  { key: "repertoire", label: "Répertoire" },
  { key: "cash", label: "Trésorerie" },
  { key: "stats", label: "Statistiques" },
];

function Shell() {
  const { state, ready, loadError, status, update, toast } = useStore();
  const [tab, setTab] = useState<Tab>("orders");
  const [editId, setEditId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const onImport = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = normalizeImport(JSON.parse(String(reader.result)));
        if (!confirm("Remplacer les données actuelles par cette sauvegarde ?")) return;
        update((draft) => {
          Object.assign(draft, imported);
        });
        toast(`Sauvegarde importée : ${imported.orders.length} ordres.`);
      } catch {
        toast("Fichier de sauvegarde invalide.", "err");
      }
    };
    reader.readAsText(file);
  };

  const clearDb = () => {
    if (confirm("Vider entièrement la base de données ? Cette action est irréversible.")) {
      update((draft) => {
        Object.assign(draft, emptyState());
      });
    }
  };

  if (loadError) {
    return (
      <div className="boot-error">
        <h1>CARLAB Atelier</h1>
        <p>Impossible de joindre l'API ({loadError}). Lance l'application avec <code>npm run dev</code>.</p>
      </div>
    );
  }
  if (!ready) return <div className="boot-error">Chargement…</div>;

  return (
    <>
      <nav>
        <div className="logo">
          CAR<b>LAB</b>
        </div>
        {TABS.map((t) => (
          <button
            key={t.key}
            className={tab === t.key ? "on" : ""}
            onClick={() => {
              setTab(t.key);
              if (t.key !== "orders") setEditId(null);
            }}
          >
            {t.label}
          </button>
        ))}
        <div className="sp" />
        <a className="btn-nav" href={exportUrl}>
          Exporter les données
        </a>
        <button className="sm" onClick={() => fileRef.current?.click()}>
          Importer une sauvegarde
        </button>
        <button className="sm" onClick={clearDb} style={{ color: "var(--rd)" }}>
          Vider la BDD
        </button>
        <span
          className={`backup-dot ${status === "error" ? "err" : status === "saved" ? "on" : ""}`}
          title={
            status === "saving"
              ? "Sauvegarde en cours…"
              : status === "saved"
                ? "Données enregistrées sur le serveur"
                : status === "error"
                  ? "Échec de la sauvegarde serveur"
                  : "Sauvegarde automatique active"
          }
        />
        <input
          ref={fileRef}
          type="file"
          accept=".json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onImport(f);
            e.target.value = "";
          }}
        />
      </nav>
      <main>
        {tab === "orders" && (
          <OrdersPage
            editId={editId}
            onDone={() => {
              setEditId(null);
            }}
          />
        )}
        {tab === "historique" && (
          <HistoryPage
            onEdit={(id) => {
              setEditId(id);
              setTab("orders");
            }}
          />
        )}
        {tab === "mech" && <TeamPage />}
        {tab === "repertoire" && <DirectoryPage />}
        {tab === "cash" && <CashPage />}
        {tab === "stats" && <StatsPage />}
      </main>
    </>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}
