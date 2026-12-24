import { useEffect, useRef, useState } from "react";
import { normalizeImport } from "./domain/migrate";
import { emptyState } from "./domain/types";
import { exportUrl } from "./ui/api";
import { BackupsModal } from "./ui/components/BackupsModal";
import { Icon } from "./ui/components/icons";
import { CashPage } from "./ui/pages/CashPage";
import { DashboardPage } from "./ui/pages/DashboardPage";
import { DirectoryPage } from "./ui/pages/DirectoryPage";
import { HistoryPage } from "./ui/pages/HistoryPage";
import { OrdersPage } from "./ui/pages/OrdersPage";
import { StatsPage } from "./ui/pages/StatsPage";
import { TeamPage } from "./ui/pages/TeamPage";
import { StoreProvider, useStore } from "./ui/store";
import { TABS, type Tab } from "./ui/tabs";

function Shell() {
  const { ready, loadError, status, update, toast } = useStore();
  const [tab, setTab] = useState<Tab>("dashboard");
  const [editId, setEditId] = useState<string | null>(null);
  const [backupsOpen, setBackupsOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const current = TABS.find((t) => t.key === tab);
    document.title = current ? `${current.label} · CARLAB Atelier` : "CARLAB Atelier";
  }, [tab]);

  const navigate = (next: Tab) => {
    setTab(next);
    if (next !== "orders") setEditId(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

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
      toast("Base de données vidée.");
    }
  };

  if (loadError) {
    return (
      <div className="boot-error">
        <h1>CARLAB Atelier</h1>
        <p>
          Impossible de joindre l'API ({loadError}). Lance l'application avec <code>npm run dev</code> ou{" "}
          <code>npm start</code>.
        </p>
      </div>
    );
  }
  if (!ready) {
    return (
      <div className="boot-error boot-loading" role="status" aria-live="polite">
        Chargement de l'atelier…
      </div>
    );
  }

  const saveLabel =
    status === "saving"
      ? "Sauvegarde en cours…"
      : status === "saved"
        ? "Données enregistrées sur le serveur"
        : status === "error"
          ? "Échec de la sauvegarde serveur"
          : "Sauvegarde automatique active";

  return (
    <>
      <a className="skip-link" href="#main">
        Aller au contenu
      </a>
      <nav aria-label="Navigation principale">
        <div className="logo">
          CAR<b>LAB</b>
        </div>
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            className={tab === t.key ? "on" : ""}
            aria-current={tab === t.key ? "page" : undefined}
            onClick={() => navigate(t.key)}
          >
            <Icon name={t.icon} className="icon nav-icon" />
            <span>{t.label}</span>
          </button>
        ))}
        <div className="sp" />
        <div className="nav-sep" aria-hidden="true" />
        <button
          type="button"
          className="sm"
          title="Sauvegardes de la base"
          onClick={() => setBackupsOpen(true)}
        >
          <Icon name="archive" className="icon nav-icon" />
          <span>Sauvegardes</span>
        </button>
        <a className="btn-nav sm" href={exportUrl} title="Télécharger une sauvegarde JSON">
          <Icon name="download" className="icon nav-icon" />
          <span>Exporter</span>
        </a>
        <button
          type="button"
          className="sm"
          title="Importer une sauvegarde JSON"
          onClick={() => fileRef.current?.click()}
        >
          <Icon name="upload" className="icon nav-icon" />
          <span>Importer</span>
        </button>
        <button type="button" className="sm danger-link" onClick={clearDb}>
          <Icon name="trash" className="icon nav-icon" />
          <span>Vider la BDD</span>
        </button>
        <span
          className={`backup-dot ${status === "error" ? "err" : status === "saved" ? "on" : ""}`}
          title={saveLabel}
          role="status"
          aria-label={saveLabel}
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
      <main id="main" tabIndex={-1}>
        {tab === "dashboard" && <DashboardPage onNavigate={navigate} />}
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
              window.scrollTo({ top: 0 });
            }}
          />
        )}
        {tab === "mech" && <TeamPage />}
        {tab === "repertoire" && <DirectoryPage />}
        {tab === "cash" && <CashPage />}
        {tab === "stats" && <StatsPage />}
      </main>
      <BackupsModal open={backupsOpen} onClose={() => setBackupsOpen(false)} />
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
