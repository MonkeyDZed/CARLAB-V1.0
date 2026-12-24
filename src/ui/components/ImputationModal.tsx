import { useState } from "react";
import { avanceRestante, due, type PersonKey } from "../../domain/commission";
import { today } from "../../domain/dates";
import { defaultIdGen } from "../../domain/registry";
import type { Imputation } from "../../domain/types";
import { fmt } from "../format";
import { useStore } from "../store";
import { Button, Field, Modal } from "./ui";

export type ImputationTarget = { key: PersonKey; id: string };

interface Props {
  target: ImputationTarget | null;
  onClose: () => void;
}

/**
 * Imputation manuelle d'une partie de l'acompte sur des commissions/salaires déjà acquis.
 * Jamais automatique : montant saisi par l'utilisateur, plafonné à l'avance restante
 * et à ce qui est encore dû à la personne.
 * Monter avec une clé (`key={cible}`) pour repartir d'un état neuf.
 */
export function ImputationModal({ target, onClose }: Props) {
  const { state, update, toast } = useStore();
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today());

  if (!target) return null;
  const person =
    target.key === "mechId"
      ? state.mechanics.find((m) => m.id === target.id)
      : state.apprentices.find((a) => a.id === target.id);
  if (!person) return null;

  const avance = avanceRestante(state, target.key, target.id);
  const payable = Math.max(0, due(state, target.key, target.id));
  const maxImp = Math.min(avance, payable);
  const amt = parseFloat(amount) || 0;

  const confirm = () => {
    if (isNaN(amt) || amt <= 0 || amt > maxImp + 1e-6) {
      toast(`Montant invalide : entre 1 et ${fmt(maxImp)} DA.`, "err");
      return;
    }
    update((draft) => {
      const i: Imputation = {
        id: defaultIdGen(),
        mechId: target.key === "mechId" ? target.id : "",
        apprId: target.key === "apprId" ? target.id : "",
        orderId: "",
        amount: amt,
        date: date || today(),
      };
      draft.imputations.push(i);
    });
    toast(`Imputation de ${fmt(amt)} sur l'acompte de ${person.name}.`);
    onClose();
  };

  return (
    <Modal open title="Imputer sur l'acompte" onClose={onClose}>
      <p className="mu pm-vehicle">{person.name}</p>
      <table className="pm-summary">
        <tbody>
          <tr>
            <td>Acompte en cours</td>
            <td className="n">{fmt(avance)}</td>
          </tr>
          <tr>
            <td>Disponible à imputer aujourd'hui</td>
            <td className="n">{fmt(maxImp)}</td>
          </tr>
        </tbody>
      </table>
      <Field label="Montant à imputer (DA)">
        <input
          type="number"
          min="0"
          max={maxImp}
          step="any"
          value={amount}
          placeholder="0"
          onChange={(e) => setAmount(e.target.value)}
        />
      </Field>
      <Field label="Date">
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <p className="pm-hint mu">
        Écriture comptable : l'acompte restant et ce qui reste à payer diminuent tous les deux, ton solde net ne change
        pas.
      </p>
      <div className="row modal-actions">
        <Button variant="primary" onClick={confirm}>
          Valider l'imputation
        </Button>
        <Button onClick={onClose}>Annuler</Button>
      </div>
    </Modal>
  );
}
