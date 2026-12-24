import { useState } from "react";
import { today } from "../../domain/dates";
import type { Order } from "../../domain/types";
import { fmt } from "../format";
import { useStore } from "../store";
import { Button, Modal } from "./ui";

interface Props {
  orderId: string | null;
  oldStatus: Order["status"] | null;
  onClose: () => void;
}

/** Modal de paiement (partiel ou total), porté depuis openPartialModal/confirmPartial du HTML. */
export function PaymentModal({ orderId, oldStatus, onClose }: Props) {
  const { state, update } = useStore();
  const order = orderId ? state.orders.find((o) => o.id === orderId) : undefined;
  const isNewPrice = ((order?.price || 0) === 0);
  const remain = order ? order.price - (order.amountPaid || 0) : 0;

  const [amount, setAmount] = useState(String(remain > 0 ? remain : 0));
  const [priceInput, setPriceInput] = useState("");
  const [date, setDate] = useState(today());
  const [note, setNote] = useState("");

  if (!order) return null;

  const amt = parseFloat(amount) || 0;
  const totalPrice = isNewPrice ? parseFloat(priceInput) || 0 : order.price || 0;
  const previewRemain = totalPrice - ((order.amountPaid || 0) + amt);

  const confirm = () => {
    update((draft) => {
      const o = draft.orders.find((x) => x.id === orderId);
      if (!o) return;
      if ((o.price || 0) === 0) o.price = parseFloat(priceInput) || 0;
      const a = parseFloat(amount) || 0;
      o.amountPaid = (o.amountPaid || 0) + a;
      if (a > 0) {
        o.paidDate = date || today();
        if (o.amountPaid >= o.price) {
          o.status = "Payé";
          o.amountPaid = o.price;
        } else {
          o.status = "Partiellement payé";
        }
      }
    });
    onClose();
  };

  const cancel = () => {
    if (oldStatus) {
      update((draft) => {
        const o = draft.orders.find((x) => x.id === orderId);
        if (o) o.status = oldStatus;
      });
    }
    onClose();
  };

  return (
    <Modal open title="Encaisser un paiement" onClose={cancel}>
      <p className="mu">
        {order.vehicle} ({order.plate})
      </p>
      <table className="pm-summary">
        <tbody>
          <tr>
            <td>Prix total</td>
            <td className="n">{isNewPrice ? "À définir" : fmt(order.price)}</td>
          </tr>
          <tr>
            <td>Déjà payé</td>
            <td className="n">{fmt(order.amountPaid || 0)}</td>
          </tr>
        </tbody>
      </table>
      {isNewPrice && (
        <label className="field">
          <span>Prix total de l'ordre (DA)</span>
          <input type="number" min="0" value={priceInput} onChange={(e) => setPriceInput(e.target.value)} />
        </label>
      )}
      <label className="field">
        <span>Montant à encaisser (DA)</span>
        <input type="number" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </label>
      <label className="field">
        <span>Date</span>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </label>
      <label className="field">
        <span>Note</span>
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Acompte, solde…" />
      </label>
      <p className="pm-reste">Reste après ce paiement : {fmt(previewRemain > 0 ? previewRemain : 0)}</p>
      <div className="row">
        <Button variant="primary" onClick={confirm}>
          Valider le paiement
        </Button>
        <Button onClick={cancel}>Annuler</Button>
      </div>
      {amt === 0 && <p className="mu">Montant 0 : rien ne sera encaissé (le statut choisi est conservé).</p>}
    </Modal>
  );
}
