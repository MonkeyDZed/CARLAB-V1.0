import { useState } from "react";
import { defaultIdGen, norm, nplate } from "../../domain/registry";
import type { Order, Vehicle } from "../../domain/types";
import { Button, Card, Field } from "../components/ui";
import { fmt } from "../format";
import { useStore } from "../store";

export function DirectoryPage() {
  const { state, update, toast } = useStore();
  const [cName, setCName] = useState("");
  const [cPhone, setCPhone] = useState("");
  const [vPlate, setVPlate] = useState("");
  const [vModel, setVModel] = useState("");
  const [vClient, setVClient] = useState("");

  const ordC = (name: string) => state.orders.filter((o) => norm(o.client) === norm(name));
  const ordV = (v: Vehicle) =>
    v.plate
      ? state.orders.filter((o) => nplate(o.plate) === nplate(v.plate))
      : state.orders.filter((o) => !nplate(o.plate) && norm(o.vehicle) === norm(v.model));
  const tot = (l: Order[]) => l.reduce((a, o) => a + (o.price || 0), 0);
  const rest = (l: Order[]) => l.filter((o) => o.status !== "Payé").reduce((a, o) => a + (o.price || 0) - (o.amountPaid || 0), 0);

  const cls = state.clients.slice().sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
  const vhs = state.vehicles.slice().sort((a, b) => String(a.model || "").localeCompare(String(b.model || "")));

  const addClient = () => {
    if (!norm(cName)) {
      toast("Indique le nom du client.", "err");
      return;
    }
    if (state.clients.some((c) => norm(c.name) === norm(cName))) {
      toast("Ce client existe déjà dans le répertoire.", "err");
      return;
    }
    update((draft) => {
      draft.clients.push({ id: defaultIdGen(), name: cName.trim(), phone: cPhone.trim() });
    });
    setCName("");
    setCPhone("");
  };

  const delClient = (id: string) => {
    if (confirm("Supprimer ce client du répertoire ? Les ordres passés restent inchangés.")) {
      update((draft) => {
        draft.clients = draft.clients.filter((c) => c.id !== id);
      });
    }
  };

  const renClient = (id: string) => {
    const c = state.clients.find((x) => x.id === id);
    if (!c) return;
    const nn = prompt("Nouveau nom pour " + c.name + " :", c.name);
    if (nn === null) return;
    const nv = String(nn).trim();
    if (!norm(nv) || norm(nv) === norm(c.name)) return;
    update((draft) => {
      const cur = draft.clients.find((x) => x.id === id);
      if (!cur) return;
      const dup = draft.clients.find((x) => x.id !== id && norm(x.name) === norm(nv));
      draft.orders.forEach((o) => {
        if (norm(o.client) === norm(cur.name)) o.client = nv;
      });
      if (dup) {
        if (!dup.phone) dup.phone = cur.phone || "";
        draft.clients = draft.clients.filter((x) => x.id !== id);
      } else {
        cur.name = nv;
      }
    });
  };

  const addVehicle = () => {
    if (!nplate(vPlate) && !norm(vModel)) {
      toast("Indique au moins l'immatriculation ou le modèle.", "err");
      return;
    }
    if (nplate(vPlate) && state.vehicles.some((v) => nplate(v.plate) === nplate(vPlate))) {
      toast("Ce véhicule (immat) existe déjà dans le répertoire.", "err");
      return;
    }
    if (!nplate(vPlate) && state.vehicles.some((v) => !nplate(v.plate) && norm(v.model) === norm(vModel))) {
      toast("Ce modèle existe déjà dans le répertoire.", "err");
      return;
    }
    update((draft) => {
      draft.vehicles.push({ id: defaultIdGen(), plate: vPlate.trim(), model: vModel.trim(), clientId: vClient });
    });
    setVPlate("");
    setVModel("");
    setVClient("");
  };

  const delVeh = (id: string) => {
    if (confirm("Supprimer ce véhicule du répertoire ? Les ordres passés restent inchangés.")) {
      update((draft) => {
        draft.vehicles = draft.vehicles.filter((v) => v.id !== id);
      });
    }
  };

  const renVehPlate = (id: string) => {
    const v = state.vehicles.find((x) => x.id === id);
    if (!v) return;
    const nn = prompt("Nouvelle immatriculation :", v.plate);
    if (nn === null) return;
    const np = String(nn).trim();
    if (!nplate(np)) {
      toast("Immatriculation invalide.", "err");
      return;
    }
    if (state.vehicles.some((x) => x.id !== id && nplate(x.plate) === nplate(np))) {
      toast("Un autre véhicule a déjà cette immatriculation.", "err");
      return;
    }
    update((draft) => {
      const cur = draft.vehicles.find((x) => x.id === id);
      if (!cur) return;
      draft.orders.forEach((o) => {
        if (nplate(o.plate) === nplate(cur.plate)) o.plate = np;
      });
      cur.plate = np;
    });
  };

  const renVehModel = (id: string) => {
    const v = state.vehicles.find((x) => x.id === id);
    if (!v) return;
    const nn = prompt("Nouveau modèle :", v.model);
    if (nn === null) return;
    const nm = String(nn).trim();
    if (!norm(nm)) {
      toast("Indique le modèle.", "err");
      return;
    }
    update((draft) => {
      const cur = draft.vehicles.find((x) => x.id === id);
      if (!cur) return;
      if (cur.plate) draft.orders.forEach((o) => {
        if (nplate(o.plate) === nplate(cur.plate)) o.vehicle = nm;
      });
      else draft.orders.forEach((o) => {
        if (!nplate(o.plate) && norm(o.vehicle) === norm(cur.model)) o.vehicle = nm;
      });
      cur.model = nm;
    });
  };

  return (
    <>
      <h1>Répertoire</h1>

      <h2>Clients</h2>
      <Card>
        <div className="row">
          <Field label="Nom">
            <input value={cName} onChange={(e) => setCName(e.target.value)} />
          </Field>
          <Field label="Téléphone">
            <input value={cPhone} onChange={(e) => setCPhone(e.target.value)} />
          </Field>
          <Button variant="primary" className="self-end" onClick={addClient}>
            Ajouter le client
          </Button>
        </div>
      </Card>
      {cls.length ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Nom</th>
                <th>Téléphone</th>
                <th className="n">Ordres</th>
                <th className="n">CA total</th>
                <th className="n">Reste à encaisser</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {cls.map((c) => {
                const l = ordC(c.name);
                const r = rest(l);
                return (
                  <tr key={c.id}>
                    <td>{c.name}</td>
                    <td>
                      <input
                        className="input-sm"
                        value={c.phone || ""}
                        placeholder="Téléphone…"
                        onChange={(e) => {
                          const val = e.target.value;
                          update((draft) => {
                            const x = draft.clients.find((y) => y.id === c.id);
                            if (x) x.phone = val.trim();
                          });
                        }}
                      />
                    </td>
                    <td className="n">{l.length}</td>
                    <td className="n">{fmt(tot(l))}</td>
                    <td className={`n ${r > 0 ? "wa" : "mu"}`}>{fmt(r)}</td>
                    <td className="n">
                      <button className="lnk" onClick={() => renClient(c.id)}>
                        Renommer
                      </button>
                      <button className="lnk" onClick={() => delClient(c.id)}>
                        Supprimer
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty">Aucun client. Ils s'ajoutent automatiquement à la première commande, ou ajoute-les ici.</div>
      )}

      <h2>Véhicules</h2>
      <Card>
        <div className="row">
          <Field label="Immatriculation">
            <input value={vPlate} onChange={(e) => setVPlate(e.target.value)} placeholder="Optionnel" />
          </Field>
          <Field label="Modèle">
            <input value={vModel} onChange={(e) => setVModel(e.target.value)} placeholder="Clio 4 1.5 dCi" />
          </Field>
          <Field label="Client">
            <select value={vClient} onChange={(e) => setVClient(e.target.value)}>
              <option value="">Aucun</option>
              {cls.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <Button variant="primary" className="self-end" onClick={addVehicle}>
            Ajouter le véhicule
          </Button>
        </div>
      </Card>
      {vhs.length ? (
        <>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Immat</th>
                  <th>Modèle</th>
                  <th>Client</th>
                  <th className="n">Ordres</th>
                  <th className="n">CA total</th>
                  <th className="n">Reste à encaisser</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {vhs.map((v) => {
                  const l = ordV(v);
                  const r = rest(l);
                  return (
                    <tr key={v.id}>
                      <td>{v.plate ? v.plate : <span className="mu">–</span>}</td>
                      <td>{v.model}</td>
                      <td>
                        <select
                          value={v.clientId}
                          onChange={(e) => {
                            const val = e.target.value;
                            update((draft) => {
                              const x = draft.vehicles.find((y) => y.id === v.id);
                              if (x) x.clientId = val;
                            });
                          }}
                        >
                          <option value="">Aucun</option>
                          {cls.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="n">{l.length}</td>
                      <td className="n">{fmt(tot(l))}</td>
                      <td className={`n ${r > 0 ? "wa" : "mu"}`}>{fmt(r)}</td>
                      <td className="n">
                        <button className="lnk" onClick={() => renVehModel(v.id)}>
                          Modèle
                        </button>
                        {v.plate && (
                          <button className="lnk" onClick={() => renVehPlate(v.id)}>
                            Immat
                          </button>
                        )}
                        <button className="lnk" onClick={() => delVeh(v.id)}>
                          Supprimer
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mu">
            Renommer un modèle ou une immat met à jour les ordres passés correspondants. Les stats sont calculées à partir
            du texte des ordres.
          </p>
        </>
      ) : (
        <div className="empty">Aucun véhicule. Ils s'ajoutent automatiquement à la première commande, ou ajoute-les ici.</div>
      )}
    </>
  );
}
