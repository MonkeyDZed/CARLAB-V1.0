import { useState } from "react";
import { today } from "../../domain/dates";
import { defaultIdGen } from "../../domain/registry";
import { Button, Card, Field } from "../components/ui";
import { fmt } from "../format";
import { useStore } from "../store";

export function TeamPage() {
  const { state, update, toast } = useStore();
  const [mName, setMName] = useState("");
  const [mRate, setMRate] = useState("30");
  const [aName, setAName] = useState("");
  const [aDaily, setADaily] = useState("1000");
  const [dAppr, setDAppr] = useState("");
  const [dDate, setDDate] = useState(today());
  const [dMech, setDMech] = useState("default");

  const mechName = (id: string) => state.mechanics.find((m) => m.id === id)?.name ?? "–";
  const apprName = (id: string) => state.apprentices.find((a) => a.id === id)?.name ?? "–";
  const nDays = (id: string) => state.days.filter((d) => d.apprId === id).length;

  const addMech = () => {
    const rate = parseFloat(mRate);
    if (!mName.trim() || isNaN(rate)) {
      toast("Indique le nom et le pourcentage.", "err");
      return;
    }
    update((draft) => {
      draft.mechanics.push({ id: defaultIdGen(), name: mName.trim(), rate });
    });
    toast("Mécanicien ajouté.");
    setMName("");
  };

  const changeRate = (id: string) => {
    const m = state.mechanics.find((x) => x.id === id);
    if (!m) return;
    const r = parseFloat(prompt("Nouveau taux (%) pour " + m.name + " :", String(m.rate)) ?? "");
    if (!isNaN(r)) {
      update((draft) => {
        const x = draft.mechanics.find((y) => y.id === id);
        if (x) x.rate = r;
      });
      toast("Taux mis à jour.");
    }
  };

  const delMech = (id: string) => {
    if (
      state.orders.some((o) => o.mechId === id) ||
      state.days.some((d) => d.mechId === id) ||
      state.apprentices.some((x) => x.mechId === id)
    ) {
      toast("Ce mécanicien est lié à des ordres, des journées ou des apprentis : impossible de le supprimer.", "err");
      return;
    }
    if (confirm("Supprimer ce mécanicien ?")) {
      update((draft) => {
        draft.mechanics = draft.mechanics.filter((m) => m.id !== id);
      });
    }
  };

  const addAppr = () => {
    const daily = parseFloat(aDaily);
    if (!aName.trim() || isNaN(daily) || daily < 0) {
      toast("Indique le nom et le tarif par jour.", "err");
      return;
    }
    update((draft) => {
      draft.apprentices.push({
        id: defaultIdGen(),
        name: aName.trim(),
        daily,
        mechId: draft.mechanics.length === 1 ? draft.mechanics[0].id : "",
      });
    });
    toast("Apprenti ajouté.");
    setAName("");
  };

  const changeDaily = (id: string) => {
    const a = state.apprentices.find((x) => x.id === id);
    if (!a) return;
    const r = parseFloat(prompt("Nouveau tarif par jour (DA) pour " + a.name + " :", String(a.daily)) ?? "");
    if (!isNaN(r) && r >= 0) {
      update((draft) => {
        const x = draft.apprentices.find((y) => y.id === id);
        if (x) x.daily = r;
      });
      toast("Tarif journalier mis à jour.");
    }
  };

  const delAppr = (id: string) => {
    if (state.days.some((d) => d.apprId === id) || state.payouts.some((p) => p.apprId === id)) {
      toast("Cet apprenti a des journées ou des versements enregistrés : impossible de le supprimer.", "err");
      return;
    }
    if (confirm("Supprimer cet apprenti ?")) {
      update((draft) => {
        draft.apprentices = draft.apprentices.filter((x) => x.id !== id);
      });
    }
  };

  const pointDay = (apprId: string, date: string, mechChoice: string) => {
    const x = state.apprentices.find((a) => a.id === apprId);
    if (!x) return;
    if (state.days.some((d) => d.apprId === apprId && d.date === date)) {
      toast(x.name + " est déjà pointé le " + date + ".", "err");
      return;
    }
    update((draft) => {
      const a = draft.apprentices.find((y) => y.id === apprId);
      if (!a) return;
      const mid = mechChoice === "default" ? a.mechId || "" : mechChoice;
      const m2 = draft.mechanics.some((m) => m.id === mid) ? mid : "";
      // mechId = information (avec qui l'apprenti a travaillé) ; l'atelier paie 100 % du salaire.
      draft.days.push({ id: defaultIdGen(), apprId, date, rate: a.daily, mechId: m2, mechPart: 0 });
    });
    toast(`Journée pointée : ${x.name} · ${date}.`);
  };

  const delDay = (id: string) => {
    const removed = state.days.find((d) => d.id === id);
    if (!removed) return;
    update((draft) => {
      draft.days = draft.days.filter((d) => d.id !== id);
    });
    toast("Journée supprimée.", "ok", {
      label: "Annuler",
      run: () =>
        update((draft) => {
          if (!draft.days.some((d) => d.id === removed.id)) draft.days.push(removed);
        }),
    });
  };

  const lastDays = state.days.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 20);

  return (
    <>
      <h1>Équipe</h1>

      <h2>Mécaniciens (payés au pourcentage)</h2>
      <Card>
        <div className="row">
          <Field label="Nom">
            <input value={mName} onChange={(e) => setMName(e.target.value)} />
          </Field>
          <Field label="Pourcentage sur l'ordre (%)">
            <input type="number" min="0" max="100" step="0.5" value={mRate} onChange={(e) => setMRate(e.target.value)} />
          </Field>
          <Button variant="primary" onClick={addMech} className="self-end">
            Ajouter le mécanicien
          </Button>
        </div>
      </Card>
      {state.mechanics.length ? (
        <>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Nom</th>
                  <th className="n">Taux</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {state.mechanics.map((m) => (
                  <tr key={m.id}>
                    <td>{m.name}</td>
                    <td className="n">{m.rate} %</td>
                    <td className="n">
                      <button className="lnk" onClick={() => changeRate(m.id)}>
                        Changer le taux
                      </button>
                      <button className="lnk" onClick={() => delMech(m.id)}>
                        Supprimer
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mu">Le taux est figé sur chaque ordre à sa création : le changer ne modifie pas les ordres passés.</p>
        </>
      ) : (
        <div className="empty">Aucun mécanicien. Ajoute le premier pour calculer son pourcentage.</div>
      )}

      <h2>Apprentis (payés à la journée)</h2>
      <Card>
        <div className="row">
          <Field label="Nom">
            <input value={aName} onChange={(e) => setAName(e.target.value)} />
          </Field>
          <Field label="Tarif par jour (DA)">
            <input type="number" min="0" value={aDaily} onChange={(e) => setADaily(e.target.value)} />
          </Field>
          <Button variant="primary" onClick={addAppr} className="self-end">
            Ajouter l'apprenti
          </Button>
        </div>
      </Card>

      {state.apprentices.length ? (
        <>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Nom</th>
                  <th className="n">Tarif</th>
                  <th className="n">Jours pointés</th>
                  <th>Travaille avec</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {state.apprentices.map((a) => (
                  <tr key={a.id}>
                    <td>{a.name}</td>
                    <td className="n">{fmt(a.daily)} / jour</td>
                    <td className="n">{nDays(a.id)}</td>
                    <td>
                      <select
                        value={a.mechId}
                        onChange={(e) =>
                          update((draft) => {
                            const x = draft.apprentices.find((y) => y.id === a.id);
                            if (x) x.mechId = e.target.value;
                          })
                        }
                      >
                        <option value="">Aucun (l'atelier paie tout)</option>
                        {state.mechanics.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="n">
                      <button className="lnk" onClick={() => pointDay(a.id, today(), "default")}>
                        Présent aujourd'hui
                      </button>
                      <button className="lnk" onClick={() => changeDaily(a.id)}>
                        Changer le tarif
                      </button>
                      <button className="lnk" onClick={() => delAppr(a.id)}>
                        Supprimer
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mu">
            Le tarif est figé sur chaque journée pointée. L'atelier paie la totalité du salaire de l'apprenti : le
            mécanicien n'en prend aucune part (le champ « Travaille avec » est purement informatif).
          </p>

          <Card title="Pointer une autre journée">
            <div className="row">
              <Field label="Apprenti">
                <select value={dAppr || state.apprentices[0]?.id || ""} onChange={(e) => setDAppr(e.target.value)}>
                  {state.apprentices.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Date">
                <input type="date" value={dDate} onChange={(e) => setDDate(e.target.value)} />
              </Field>
              <Field label="Avec le mécanicien (info)">
                <select value={dMech} onChange={(e) => setDMech(e.target.value)}>
                  <option value="default">Celui de l'apprenti</option>
                  {state.mechanics.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                  <option value="">Aucun (l'atelier paie tout)</option>
                </select>
              </Field>
              <Button variant="primary" className="self-end" onClick={() => pointDay(dAppr || state.apprentices[0]?.id || "", dDate || today(), dMech)}>
                Ajouter la journée
              </Button>
            </div>
          </Card>

          {lastDays.length > 0 && (
            <>
              <h2>Dernières journées pointées</h2>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Apprenti</th>
                      <th>Avec le mécanicien</th>
                      <th className="n">Tarif</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {lastDays.map((d) => (
                      <tr key={d.id}>
                        <td>{d.date}</td>
                        <td>{apprName(d.apprId)}</td>
                        <td>{d.mechId ? mechName(d.mechId) : "–"}</td>
                        <td className="n">{fmt(d.rate)}</td>
                        <td className="n">
                          <button className="lnk" onClick={() => delDay(d.id)}>
                            Supprimer
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      ) : (
        <div className="empty">Aucun apprenti. Ajoute le premier, puis pointe ses journées.</div>
      )}
    </>
  );
}
