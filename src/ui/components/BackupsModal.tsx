import { useCallback, useEffect, useState } from "react";
import { getBackups, restoreBackup, runBackup, type BackupInfo } from "../api";
import { useStore } from "../store";
import { Button, Modal } from "./ui";

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" });
}

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} Mo`;
  return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
}

export function BackupsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { reload, toast } = useStore();
  const [dir, setDir] = useState("");
  const [backups, setBackups] = useState<BackupInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmName, setConfirmName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await getBackups();
      setDir(r.dir);
      setBackups(r.backups);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setConfirmName(null);
    setError(null);
    void load();
  }, [open, load]);

  const onBackupNow = async () => {
    setBusy("create");
    setError(null);
    try {
      const r = await runBackup();
      setBackups((list) => [r.backup, ...list.filter((b) => b.name !== r.backup.name)]);
      toast("Sauvegarde créée.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const onRestore = async (name: string) => {
    setBusy(name);
    setError(null);
    try {
      const r = await restoreBackup(name);
      await reload();
      toast(`Sauvegarde restaurée : ${r.orders} ordres.`);
      setConfirmName(null);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal open={open} title="Sauvegardes de la base" onClose={onClose} wide>
      <p className="backup-intro">
        Sauvegardes automatiques au démarrage et toutes les 6 h (les 30 dernières sont conservées). Dossier :{" "}
        <code className="data-path">{dir || "…"}</code>
      </p>
      <div className="backup-actions">
        <Button variant="primary" onClick={() => void onBackupNow()} disabled={busy !== null}>
          {busy === "create" ? "Sauvegarde…" : "Sauvegarder maintenant"}
        </Button>
        <Button variant="ghost" onClick={() => void load()} disabled={loading || busy !== null}>
          Actualiser
        </Button>
      </div>
      {error && (
        <p className="backup-error" role="alert">
          {error}
        </p>
      )}
      {loading && backups.length === 0 ? (
        <p className="mu">Chargement…</p>
      ) : backups.length === 0 ? (
        <div className="empty">Aucune sauvegarde pour le moment.</div>
      ) : (
        <div className="table-wrap backup-table">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th className="n">Taille</th>
                <th className="n">Action</th>
              </tr>
            </thead>
            <tbody>
              {backups.map((b) => (
                <tr key={b.name}>
                  <td>
                    <b>{formatDate(b.createdAt)}</b>
                    <small>{b.name}</small>
                  </td>
                  <td className="n">{formatSize(b.size)}</td>
                  <td className="n">
                    {confirmName === b.name ? (
                      <span className="backup-confirm">
                        <span className="wa">Remplacer les données actuelles ?</span>
                        <Button
                          variant="danger"
                          disabled={busy !== null}
                          onClick={() => void onRestore(b.name)}
                        >
                          {busy === b.name ? "Restauration…" : "Confirmer"}
                        </Button>
                        <Button variant="ghost" disabled={busy !== null} onClick={() => setConfirmName(null)}>
                          Annuler
                        </Button>
                      </span>
                    ) : (
                      <Button
                        variant="ghost"
                        disabled={busy !== null}
                        onClick={() => setConfirmName(b.name)}
                      >
                        Restaurer
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="ledger-hint">
        Restaurer remplace l'état courant. Une sauvegarde de sécurité de l'état actuel est créée automatiquement
        avant.
      </p>
    </Modal>
  );
}
