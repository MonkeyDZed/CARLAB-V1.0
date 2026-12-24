import { useRef, useState } from "react";
import { cashKPIs, inRange, type PeriodFilter } from "../../domain/cash";
import {
  acquired,
  avanceRestante,
  due,
  imputedTo,
  isAdvance,
  nDays,
  versementsPaid,
  type PersonKey,
} from "../../domain/commission";
import { today } from "../../domain/dates";
import { defaultIdGen } from "../../domain/registry";
import type { Payout, PayoutKind } from "../../domain/types";
import { ImputationModal, type ImputationTarget } from "../components/ImputationModal";
import { LedgerDrawer } from "../components/LedgerDrawer";
import { Button, Card, Chips, Field, Kpi } from "../components/ui";
import { fmt } from "../format";
import { useStore } from "../store";

type PeriodKey = NonNullable<PeriodFilter["period"]>;

export function CashPage() {
  const { state, update, toast } = useStore();
  const [period, setPeriod] = useState<PeriodKey>("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [who, setWho] = useState("");
  const [mvKind, setMvKind] = useState<PayoutKind>("versement");
  const [amt, setAmt] = useState("");
  const [pdate, setPdate] = useState(today());
  const [note, setNote] = useState("");
  const [drawer, setDrawer] = useState<ImputationTarget | null>(null);
  const [impTarget, setImpTarget] = useState<ImputationTarget | null>(null);
  const formRef = useRef<HTMLDivElement>(null);

  const todayISO = today();
  const filter: PeriodFilter = { period, from: from || undefined, to: to || undefined };
  const inR = (d: string) => inRange(d, filter, todayISO);
  const k = cashKPIs(state, filter, todayISO);

  const whoOptions = [
    ...state.mechanics.map((m) => ({ value: `mechId:${m.id}`, label: m.name })),
    ...state.apprentices.map((a) => ({ value: `apprId:${a.id}`, label: `${a.name} (apprenti)` })),
  ];

  const addPay = () => {
    const value = who || whoOptions[0]?.value || "";
    const [key, id] = value.split(":");
    const amount = parseFloat(amt);
    if (!key || !id || isNaN(amount) || amount <= 0) {
      toast("Choisis une personne et un montant.", "err");
      return;
    }
    const p: Payout = {
      id: defaultIdGen(),
      mechId: "",
      apprId: "",
      amount,
      date: pdate || today(),
      note,
    };
    if (key === "mechId") p.mechId = id;
    else p.apprId = id;
    if (mvKind === "acompte") p.kind = "acompte";
    update((draft) => {
      draft.payouts.push(p);
    });
    setAmt("");
    setNote("");
    toast(mvKind === "acompte" ? "Acompte enregistré." : "Versement enregistré.");
  };

  const payDue = (k2: PersonKey, id: string, rest: number) => {
    const person = k2 === "mechId" ? state.mechanics.find((m) => m.id === id) : state.apprentices.find((a) => a.id === id);
    if (!(rest > 0)) return;
    const pid = defaultIdGen();
    update((draft) => {
      const p: Payout = { id: pid, mechId: "", apprId: "", amount: rest, date: today(), note: "Solde" };
      if (k2 === "mechId") p.mechId = id;
      else p.apprId = id;
      draft.payouts.push(p);
    });
    toast(`Versement de ${fmt(rest)} à ${person?.name ?? "?"}.`, "ok", {
      label: "Annuler",
      run: () =>
        update((draft) => {
          draft.payouts = draft.payouts.filter((p) => p.id !== pid);
        }),
    });
  };

  const delPay = (id: string) => {
    const removed = state.payouts.find((p) => p.id === id);
    if (!removed) return;
    update((draft) => {
      draft.payouts = draft.payouts.filter((p) => p.id !== id);
    });
    toast("Mouvement supprimé.", "ok", {
      label: "Annuler",
      run: () =>
        update((draft) => {
          if (!draft.payouts.some((p) => p.id === removed.id)) draft.payouts.push(removed);
        }),
    });
  };

  const quickMove = (kind: PayoutKind, target: ImputationTarget) => {
    setMvKind(kind);
    setWho(`${target.key}:${target.id}`);
    setDrawer(null);
    requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
  };

  const pays = state.payouts
    .filter((p) => inR(p.date))
    .sort((a, b) => b.date.localeCompare(a.date));

  const personName = (p: Payout) =>
    state.mechanics.find((m) => m.id === p.mechId)?.name ??
    state.apprentices.find((a) => a.id === p.apprId)?.name ??
    "–";

  return (
    <>
      <h1>Trésorerie</h1>

      <div className="row">
        <Chips>
          <button className={period === "today" ? "on" : ""} onClick={() => { setPeriod("today"); setFrom(""); setTo(""); }}>Aujourd'hui</button>
          <button className={period === "yesterday" ? "on" : ""} onClick={() => { setPeriod("yesterday"); setFrom(""); setTo(""); }}>Hier</button>
          <button className={period === "month" ? "on" : ""} onClick={() => { setPeriod("month"); setFrom(""); setTo(""); }}>Mois courant</button>
          <button className={period === "all" ? "on" : ""} onClick={() => { setPeriod("all"); setFrom(""); setTo(""); }}>Période totale</button>
        </Chips>
        <div className="row">
          <Field label="Du">
            <input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPeriod("all"); }} />
          </Field>
          <Field label="Au">
            <input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPeriod("all"); }} />
          </Field>
          <Button onClick={() => { setFrom(""); setTo(""); setPeriod("all"); }}>Effacer dates</Button>
        </div>
      </div>

      <div className="kpis">
        <Kpi label="Encaissé (ordres payés)" value={fmt(k.enc)} />
        <Kpi label="Commissions mécaniciens" value={fmt(k.cm)} />
        <Kpi label="Salaires apprentis" value={fmt(k.sal)} sub="payés par l'atelier" />
        <Kpi label="Reste pour l'atelier" value={fmt(k.resteAtelier)} big />
        <Kpi
          label="Trésorerie disponible"
          value={fmt(k.tresorerieDispo)}
          sub="encaissé − versements & acomptes"
          tone={k.tresorerieDispo < 0 ? "warn" : undefined}
        />
        <Kpi label="À encaisser (en cours / terminés)" value={fmt(k.pend)} />
      </div>

      <h2>Ce que tu dois à chaque mécanicien (depuis le début)</h2>
      {state.mechanics.length ? (
        <>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Mécanicien</th>
                  <th className="n">Commission acquise</th>
                  <th className="n">Versé</th>
                  <th className="n">Imputé</th>
                  <th className="n">Reste à payer</th>
                  <th className="n">Acompte en cours</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {state.mechanics.map((m) => {
                  const ac = acquired(state, "mechId", m.id);
                  const vs = versementsPaid(state, "mechId", m.id);
                  const imp = imputedTo(state, "mechId", m.id);
                  const av = avanceRestante(state, "mechId", m.id);
                  const rest = Math.max(0, due(state, "mechId", m.id));
                  return (
                    <tr key={m.id}>
                      <td>
                        <button
                          type="button"
                          className="lnk person-link"
                          title="Voir le relevé de compte"
                          onClick={() => setDrawer({ key: "mechId", id: m.id })}
                        >
                          {m.name}
                        </button>
                      </td>
                      <td className="n">{fmt(ac)}</td>
                      <td className="n">{fmt(vs)}</td>
                      <td className="n">{imp > 0 ? fmt(imp) : <span className="mu">—</span>}</td>
                      <td className={`n ${rest > 0 ? "wa" : "ok"}`}><b>{fmt(rest)}</b></td>
                      <td className="n">
                        {av > 0 ? <span className="badge warn">{fmt(av)}</span> : <span className="mu">—</span>}
                      </td>
                      <td className="n">
                        {rest > 0 && (
                          <button className="lnk" onClick={() => payDue("mechId", m.id, rest)}>
                            Payer le dû
                          </button>
                        )}
                        {rest > 0 && av > 0 && (
                          <button className="lnk pri" onClick={() => setImpTarget({ key: "mechId", id: m.id })}>
                            Imputer
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mu">
            Reste à payer = commission acquise − versements − imputations. Les acomptes ne sont jamais déduits
            automatiquement : ils restent dans « Acompte en cours » jusqu'à ce que tu les imputes (manuellement) sur une
            commission. Clique sur un nom pour ouvrir son relevé de compte.
          </p>
        </>
      ) : (
        <div className="empty">Ajoute un mécanicien pour suivre ses commissions.</div>
      )}

      <h2>Ce que tu dois à chaque apprenti (depuis le début)</h2>
      {state.apprentices.length ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Apprenti</th>
                <th className="n">Jours pointés</th>
                <th className="n">Salaire acquis</th>
                <th className="n">Versé</th>
                <th className="n">Imputé</th>
                <th className="n">Reste à payer</th>
                <th className="n">Acompte en cours</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {state.apprentices.map((a) => {
                const ac = acquired(state, "apprId", a.id);
                const vs = versementsPaid(state, "apprId", a.id);
                const imp = imputedTo(state, "apprId", a.id);
                const av = avanceRestante(state, "apprId", a.id);
                const rest = Math.max(0, due(state, "apprId", a.id));
                return (
                  <tr key={a.id}>
                    <td>
                      <button
                        type="button"
                        className="lnk person-link"
                        title="Voir le relevé de compte"
                        onClick={() => setDrawer({ key: "apprId", id: a.id })}
                      >
                        {a.name}
                      </button>
                    </td>
                    <td className="n">{nDays(state, a.id)}</td>
                    <td className="n">{fmt(ac)}</td>
                    <td className="n">{fmt(vs)}</td>
                    <td className="n">{imp > 0 ? fmt(imp) : <span className="mu">—</span>}</td>
                    <td className={`n ${rest > 0 ? "wa" : "ok"}`}><b>{fmt(rest)}</b></td>
                    <td className="n">
                      {av > 0 ? <span className="badge warn">{fmt(av)}</span> : <span className="mu">—</span>}
                    </td>
                    <td className="n">
                      {rest > 0 && (
                        <button className="lnk" onClick={() => payDue("apprId", a.id, rest)}>
                          Payer le dû
                        </button>
                      )}
                      {rest > 0 && av > 0 && (
                        <button className="lnk pri" onClick={() => setImpTarget({ key: "apprId", id: a.id })}>
                          Imputer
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
        <div className="empty">Ajoute un apprenti dans l'onglet Équipe pour suivre ses journées.</div>
      )}

      <div ref={formRef}>
        <Card title="Enregistrer un mouvement">
          <div className="row">
            <Field label="Personne">
              <select value={who || whoOptions[0]?.value || ""} onChange={(e) => setWho(e.target.value)}>
                {whoOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Type">
              <select value={mvKind} onChange={(e) => setMvKind(e.target.value as PayoutKind)}>
                <option value="versement">Versement (règlement)</option>
                <option value="acompte">Acompte (avance)</option>
              </select>
            </Field>
            <Field label="Montant (DA)">
              <input type="number" min="0" value={amt} onChange={(e) => setAmt(e.target.value)} />
            </Field>
            <Field label="Date">
              <input type="date" value={pdate} onChange={(e) => setPdate(e.target.value)} />
            </Field>
            <Field label="Note">
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Acompte, solde, fin de semaine…" />
            </Field>
            <Button variant="primary" className="self-end" onClick={addPay}>
              Enregistrer
            </Button>
          </div>
          {mvKind === "acompte" && (
            <p className="mu pm-hint">
              Un acompte est une avance : il n'est pas déduit automatiquement des commissions. Tu l'imputeras plus tard,
              au moment d'un paiement client ou depuis le relevé.
            </p>
          )}
        </Card>
      </div>

      <h2>Mouvements sur la période</h2>
      {pays.length > 0 ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Personne</th>
                <th>Type</th>
                <th>Note</th>
                <th className="n">Montant</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {pays.map((p) => (
                <tr key={p.id}>
                  <td>{p.date}</td>
                  <td>{personName(p)}</td>
                  <td>
                    <span className={`badge ${isAdvance(p) ? "warn" : "neutral"}`}>
                      {isAdvance(p) ? "Acompte" : "Versement"}
                    </span>
                  </td>
                  <td>{p.note}</td>
                  <td className="n">{fmt(p.amount)}</td>
                  <td className="n">
                    <button className="lnk" onClick={() => delPay(p.id)}>
                      Supprimer
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mu">Aucun mouvement sur cette période ({fmt(k.payouts)} au total).</p>
      )}

      <LedgerDrawer
        target={drawer}
        onClose={() => setDrawer(null)}
        onImpute={(t) => {
          setDrawer(null);
          setImpTarget(t);
        }}
        onQuickMove={quickMove}
      />
      <ImputationModal
        key={impTarget ? `${impTarget.key}:${impTarget.id}` : "none"}
        target={impTarget}
        onClose={() => setImpTarget(null)}
      />
    </>
  );
}
