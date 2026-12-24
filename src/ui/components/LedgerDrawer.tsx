import { ledgerData } from "../../domain/ledger";
import type { PayoutKind } from "../../domain/types";
import { fmt } from "../format";
import { useStore } from "../store";
import { Button, Empty, Modal } from "./ui";
import type { ImputationTarget } from "./ImputationModal";

interface Props {
  target: ImputationTarget | null;
  onClose: () => void;
  onImpute: (target: ImputationTarget) => void;
  onQuickMove: (kind: PayoutKind, target: ImputationTarget) => void;
}

/** Tiroir « Relevé de compte » d'un mécanicien ou d'un apprenti. */
export function LedgerDrawer({ target, onClose, onImpute, onQuickMove }: Props) {
  const { state, update, toast } = useStore();
  if (!target) return null;

  const person =
    target.key === "mechId"
      ? state.mechanics.find((m) => m.id === target.id)
      : state.apprentices.find((a) => a.id === target.id);
  if (!person) return null;

  const d = ledgerData(state, target.key, target.id);
  const role = target.key === "mechId" ? "Mécanicien" : "Apprenti";
  const payable = Math.max(0, d.payable);

  const delImputation = (entryId: string) => {
    const id = entryId.replace(/^imp-/, "");
    const removed = state.imputations.find((i) => i.id === id);
    if (!removed) return;
    update((draft) => {
      draft.imputations = draft.imputations.filter((i) => i.id !== id);
    });
    toast("Imputation supprimée.", "ok", {
      label: "Annuler",
      run: () =>
        update((draft) => {
          if (!draft.imputations.some((i) => i.id === removed.id)) draft.imputations.push(removed);
        }),
    });
  };

  return (
    <Modal open drawer title={`Relevé de compte · ${person.name}`} onClose={onClose}>
      <p className="mu pm-vehicle">
        {role} · {d.entries.length} mouvement{d.entries.length > 1 ? "s" : ""}
      </p>

      <div className="ledger-summary">
        <div className="ledger-box">
          <span>{target.key === "mechId" ? "Commission payable" : "Salaire payable"}</span>
          <b className={payable > 0 ? "wa" : "ok"}>{fmt(payable)}</b>
        </div>
        <div className="ledger-box">
          <span>Acompte en cours</span>
          <b className={d.avance > 0 ? "wa" : "ok"}>{fmt(d.avance)}</b>
        </div>
        <div className="ledger-box">
          <span>Solde net</span>
          <b className={d.soldeNet < 0 ? "wa" : "ok"}>{fmt(d.soldeNet)}</b>
        </div>
      </div>

      <div className="row ledger-actions">
        <Button onClick={() => onQuickMove("acompte", target)}>+ Acompte</Button>
        <Button onClick={() => onQuickMove("versement", target)}>+ Versement</Button>
        {d.avance > 0 && payable > 0 && (
          <Button variant="primary" onClick={() => onImpute(target)}>
            Imputer l'acompte
          </Button>
        )}
      </div>

      {d.entries.length ? (
        <div className="table-wrap ledger-table">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Libellé</th>
                <th className="n">Crédit</th>
                <th className="n">Débit</th>
                <th className="n">Imputation</th>
                <th className="n">Solde</th>
              </tr>
            </thead>
            <tbody>
              {d.entries.map((e) => (
                <tr key={e.id}>
                  <td>{e.date}</td>
                  <td>
                    {e.label}
                    {e.detail && <small className="mu">{e.detail}</small>}
                    {e.kind === "imputation" && (
                      <button type="button" className="lnk ledger-del" onClick={() => delImputation(e.id)}>
                        Supprimer
                      </button>
                    )}
                  </td>
                  <td className="n ok">{e.credit > 0 ? `+${fmt(e.credit)}` : ""}</td>
                  <td className="n wa">{e.debit > 0 ? `−${fmt(e.debit)}` : ""}</td>
                  <td className="n info">{e.imputation > 0 ? fmt(e.imputation) : ""}</td>
                  <td className={`n ${e.solde < 0 ? "wa" : e.solde > 0 ? "ok" : "mu"}`}>
                    <b>{fmt(e.solde)}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>Aucun mouvement pour l'instant.</Empty>
      )}
      <p className="mu ledger-hint">
        Solde net = commissions/salaires acquis − versements − acomptes. Une imputation ne change pas le solde net :
        elle répartit la commission entre remboursement de l'acompte et reste à payer.
      </p>
    </Modal>
  );
}
