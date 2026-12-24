import { useState } from "react";
import { today } from "../../domain/dates";
import type { Order } from "../../domain/types";
import { fmt } from "../format";
import { useStore } from "../store";
import { Button, Field, Modal } from "./ui";

interface Props {
  orderId: string | null;
  oldStatus: Order["status"] | null;
  onClose: () => void;
}

/**
 * Modal de paiement (partiel ou total), porté depuis openPartialModal/confirmPartial du HTML.
 * Toujours monter avec une clé (`key={orderId}`) pour repartir d'un état neuf à chaque ordre.
 */
export function PaymentModal({ orderId, oldStatus, onClose }: Props) {
  const { state, update, toast } = useStore();
  const order = orderId ? state.orders.find((o) => o.id === orderId) : undefined;
  const isNewPrice = (order?.price || 0) === 0;
  const remain = order ? order.price - (order.amountPaid || 0) : 0;

  const [amount, setAmount] = useState(String(remain > 0 ? remain : 0));
  const [priceInput, setPriceInput] = useState("");
  const [date, setDate] = useState(today());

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
    toast(amt > 0 ? `Paiement enregistré : ${fmt(amt)}.` : "Ordre mis à jour.");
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
      <p className="mu pm-vehicle">
        {order.vehicle || "Véhicule"}
        {order.plate ? ` (${order.plate})` : ""}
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
        <Field label="Prix total de l'ordre (DA)">
          <input
            type="number"
            min="0"
            step="any"
            value={priceInput}
            autoFocus
            onChange={(e) => {
              setPriceInput(e.target.value);
              // Préremplit le montant à encaisser avec le prix saisi (modifiable pour un acompte).
              setAmount(e.target.value);
            }}
          />
        </Field>
      )}
      <Field label="Montant à encaisser (DA)">
        <input type="number" min="0" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </Field>
      <Field label="Date">
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <p className="pm-reste">Reste après ce paiement : {fmt(previewRemain > 0 ? previewRemain : 0)}</p>
      <div className="row modal-actions">
        <Button variant="primary" onClick={confirm}>
          Valider le paiement
        </Button>
        <Button onClick={cancel}>Annuler</Button>
      </div>
      {amt === 0 && <p className="mu pm-hint">Montant 0 : rien ne sera encaissé (le statut choisi est conservé).</p>}
    </Modal>
  );
}
