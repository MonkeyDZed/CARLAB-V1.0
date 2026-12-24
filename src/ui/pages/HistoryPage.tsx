import { useState } from "react";
import { inRange, type PeriodFilter } from "../../domain/cash";
import { comm } from "../../domain/commission";
import { today } from "../../domain/dates";
import { STATUSES, type Order, type OrderStatus } from "../../domain/types";
import { PaymentModal } from "../components/PaymentModal";
import { Button, Card, Chips, Empty } from "../components/ui";
import { fmt } from "../format";
import { useStore } from "../store";

type PeriodKey = NonNullable<PeriodFilter["period"]>;

export function HistoryPage({ onEdit }: { onEdit: (id: string) => void }) {
  const { state, update, toast } = useStore();
  const [fv, setFv] = useState("");
  const [fc, setFc] = useState("");
  const [filter, setFilter] = useState("Tous");
  const [period, setPeriod] = useState<PeriodKey>("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [paying, setPaying] = useState<{ id: string; oldStatus: OrderStatus } | null>(null);

  const todayISO = today();

  const list = state.orders
    .filter((o) => {
      if (fv && !o.vehicle.toLowerCase().includes(fv.toLowerCase())) return false;
      if (fc && !o.client.toLowerCase().includes(fc.toLowerCase())) return false;
      if (filter !== "Tous" && o.status !== filter) return false;
      return inRange(o.date, { period, from: from || undefined, to: to || undefined }, todayISO);
    })
    .sort((a, b) => b.date.localeCompare(a.date));

  const setPeriodAndClear = (p: PeriodKey) => {
    setPeriod(p);
    setFrom("");
    setTo("");
  };

  const changeStatus = (o: Order, value: OrderStatus) => {
    const oldStatus = o.status;
    update((draft) => {
      const x = draft.orders.find((y) => y.id === o.id);
      if (x) x.status = value;
    });
    if (value === "Partiellement payé" || value === "Payé") setPaying({ id: o.id, oldStatus });
  };

  const del = (o: Order) => {
    const linked = state.imputations.filter((i) => i.orderId === o.id);
    update((draft) => {
      draft.orders = draft.orders.filter((x) => x.id !== o.id);
      if (linked.length) draft.imputations = draft.imputations.filter((i) => i.orderId !== o.id);
    });
    toast("Ordre supprimé.", "ok", {
      label: "Annuler",
      run: () =>
        update((draft) => {
          if (!draft.orders.some((x) => x.id === o.id)) draft.orders.push(o);
          for (const i of linked) {
            if (!draft.imputations.some((x) => x.id === i.id)) draft.imputations.push(i);
          }
        }),
    });
  };

  return (
    <>
      <h1>Historique des ordres de réparation</h1>
      <Card>
        <div className="row">
          <label className="field">
            <span>Véhicule</span>
            <input value={fv} onChange={(e) => setFv(e.target.value)} placeholder="Filtrer par véhicule…" />
          </label>
          <label className="field">
            <span>Client</span>
            <input value={fc} onChange={(e) => setFc(e.target.value)} placeholder="Filtrer par client…" />
          </label>
        </div>
        <Chips>
          {["Tous", ...STATUSES].map((s) => (
            <button key={s} className={filter === s ? "on" : ""} onClick={() => setFilter(s)}>
              {s}
            </button>
          ))}
        </Chips>
        <Chips>
          <button className={period === "today" ? "on" : ""} onClick={() => setPeriodAndClear("today")}>
            Aujourd'hui
          </button>
          <button className={period === "yesterday" ? "on" : ""} onClick={() => setPeriodAndClear("yesterday")}>
            Hier
          </button>
          <button className={period === "month" ? "on" : ""} onClick={() => setPeriodAndClear("month")}>
            Mois courant
          </button>
          <button className={period === "all" ? "on" : ""} onClick={() => setPeriodAndClear("all")}>
            Période totale
          </button>
        </Chips>
        <div className="row">
          <label className="field">
            <span>Du</span>
            <input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPeriod("all"); }} />
          </label>
          <label className="field">
            <span>Au</span>
            <input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPeriod("all"); }} />
          </label>
          <Button
            onClick={() => {
              setFrom("");
              setTo("");
              setPeriod("all");
            }}
          >
            Effacer dates
          </Button>
        </div>
      </Card>

      {list.length ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Véhicule</th>
                <th>Client</th>
                <th>Intervention</th>
                <th>Mécanicien</th>
                <th className="n">Prix</th>
                <th className="n">Commission</th>
                <th>Statut</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {list.map((o) => {
                const m = state.mechanics.find((x) => x.id === o.mechId);
                const already = o.amountPaid || 0;
                const remain = o.price - already;
                return (
                  <tr key={o.id}>
                    <td>{o.date}</td>
                    <td>
                      {o.vehicle}
                      <small className="mu">{o.plate}</small>
                    </td>
                    <td>{o.client}</td>
                    <td>{o.type}</td>
                    <td>{m ? <>{m.name}<small className="mu">{o.rate} %</small></> : <span className="mu">–</span>}</td>
                    <td className="n">{fmt(o.price)}</td>
                    <td className="n">{fmt(comm(o))}</td>
                    <td>
                      <select value={o.status} onChange={(e) => changeStatus(o, e.target.value as OrderStatus)}>
                        {STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                      {o.status === "Partiellement payé" && (
                        <small className="wa">Payé {fmt(already)} / Reste {fmt(remain)}</small>
                      )}
                      {o.status === "Payé" && <small className="ok">Payé intégral</small>}
                      {o.status !== "Payé" && o.status !== "Partiellement payé" && remain > 0 && (
                        <small className="mu">Non payé</small>
                      )}
                    </td>
                    <td className="n">
                      <button className="lnk" onClick={() => onEdit(o.id)}>
                        Modifier
                      </button>
                      <button className="lnk" onClick={() => del(o)}>
                        Supprimer
                      </button>
                      {o.status !== "Payé" && (
                        <button className="lnk pri" onClick={() => setPaying({ id: o.id, oldStatus: o.status })}>
                          Payer
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>Aucun ordre trouvé avec ces filtres.</Empty>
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
