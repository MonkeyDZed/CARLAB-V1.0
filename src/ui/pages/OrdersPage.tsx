import { useEffect, useState } from "react";
import { today } from "../../domain/dates";
import { defaultIdGen, norm, nplate, syncFromOrder } from "../../domain/registry";
import type { Order } from "../../domain/types";
import { Button, Card, Field } from "../components/ui";
import { useStore } from "../store";

const uid = defaultIdGen;

interface FormState {
  date: string;
  vehicle: string;
  plate: string;
  client: string;
  type: string;
  mechId: string;
}

const emptyForm = (): FormState => ({ date: today(), vehicle: "", plate: "", client: "", type: "", mechId: "" });

export function OrdersPage({ editId, onDone }: { editId: string | null; onDone: () => void }) {
  const { state, update, toast } = useStore();
  const [form, setForm] = useState<FormState>(emptyForm);

  useEffect(() => {
    const editing = editId ? state.orders.find((o) => o.id === editId) : undefined;
    setForm(
      editing
        ? { date: editing.date, vehicle: editing.vehicle, plate: editing.plate, client: editing.client, type: editing.type, mechId: editing.mechId }
        : emptyForm()
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editId]);

  const set = (k: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const onPlate = (value: string) => {
    const next = { ...form, plate: value };
    const v = state.vehicles.find((x) => nplate(x.plate) === nplate(value));
    if (v) {
      if (!next.vehicle && v.model) next.vehicle = v.model;
      const c = state.clients.find((x) => x.id === v.clientId);
      if (!next.client && c) next.client = c.name;
    }
    setForm(next);
  };

  const onVehicle = (value: string) => {
    const next = { ...form, vehicle: value };
    const ms = state.vehicles.filter((x) => x.plate && norm(x.model) === norm(value));
    if (ms.length === 1 && !next.plate) next.plate = ms[0].plate;
    setForm(next);
  };

  const submit = () => {
    if (!form.vehicle && !form.plate) {
      toast("Indique au moins le véhicule ou l'immatriculation.", "err");
      return;
    }
    update((draft) => {
      const old = editId ? draft.orders.find((o) => o.id === editId) : undefined;
      const prev = old ? { client: old.client, plate: old.plate } : null;
      let o: Order;
      if (old) {
        o = { ...old, date: form.date || today(), vehicle: form.vehicle, plate: form.plate, client: form.client, type: form.type, mechId: form.mechId };
        Object.assign(old, o);
      } else {
        const m = draft.mechanics.find((x) => x.id === form.mechId);
        o = {
          id: uid(),
          date: form.date || today(),
          vehicle: form.vehicle,
          plate: form.plate,
          client: form.client,
          type: form.type,
          price: 0,
          mechId: form.mechId,
          rate: m ? m.rate : 0,
          status: "En cours",
          amountPaid: 0,
        };
        draft.orders.push(o);
      }
      syncFromOrder(draft, o, prev);
    });
    toast(editId ? "Ordre modifié." : "Ordre enregistré.");
    if (!editId) setForm(emptyForm());
    onDone();
  };

  const models = [...new Map(state.vehicles.filter((v) => v.model).map((v) => [norm(v.model), v.model])).values()];

  return (
    <>
      <h1>Ordres de réparation</h1>
      <Card title={editId ? "Modifier l'ordre" : "Nouveau véhicule entrant"}>
        <div className="grid">
          <Field label="Date">
            <input type="date" value={form.date} onChange={set("date")} />
          </Field>
          <Field label="Véhicule">
            <input list="dl-models" placeholder="Golf 7 1.6 TDI" value={form.vehicle} onChange={(e) => onVehicle(e.target.value)} />
          </Field>
          <Field label="Immatriculation">
            <input list="dl-plates" value={form.plate} onChange={(e) => onPlate(e.target.value)} />
          </Field>
          <Field label="Client">
            <input list="dl-clients" value={form.client} onChange={set("client")} />
          </Field>
          <Field label="Intervention" wide>
            <input placeholder="Vidange + filtres, plaquettes AV…" value={form.type} onChange={set("type")} />
          </Field>
          <Field label="Mécanicien">
            <select value={form.mechId} onChange={set("mechId")}>
              <option value="">Sans mécanicien (moi)</option>
              {state.mechanics.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.rate} %)
                </option>
              ))}
            </select>
          </Field>
        </div>
        <datalist id="dl-clients">
          {state.clients.map((c) => (
            <option key={c.id} value={c.name} />
          ))}
        </datalist>
        <datalist id="dl-plates">
          {state.vehicles.filter((v) => v.plate).map((v) => (
            <option key={v.id} value={v.plate} />
          ))}
        </datalist>
        <datalist id="dl-models">
          {models.map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>
        <div className="row">
          <Button variant="primary" onClick={submit}>
            Enregistrer l'ordre
          </Button>
          {editId && <Button onClick={onDone}>Annuler</Button>}
        </div>
      </Card>
      <p className="mu">Le prix et le paiement se définissent dans l'onglet Historique via le bouton « Payer » sur la commande.</p>
    </>
  );
}
