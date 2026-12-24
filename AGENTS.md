# CARLAB Atelier - Agent Guide

## Structure
Single-file HTML application (`carlab-atelier.html`) with embedded CSS and JavaScript. No build step, no tests, no backend—runs directly in any modern browser.

## Data Storage
- **Key**: `carlab_v1` in `localStorage` (+ `carlab_v1_ver` version marker, `carlab_backup_enabled` flag)
- **Version**: `DATA_VERSION = "3"` — changing it does NOT reset data. It triggers the one-time migration at load (guarded by `carlab_v1_ver`): currently backfills `clients`/`vehicles` from existing orders, then re-persists. Initial render is unconditional.
- **Schema evolution rule**: to add a collection, add defaults to (1) `let S={...}`, (2) the SEED branch literal, (3) the import literal; migrate in the load block keyed on `storedVer !== DATA_VERSION`. Never reset user data.
- **Export/Import**: Via UI buttons (JSON file download/upload). Backups without `clients`/`vehicles` are auto-backfilled on import.

## Cash Flow Logic (Trésorerie Tab)

### Key Formulas
- **`comm(o)`**: Commission per order = `(price * rate) / 100` (if Payé) or `(amountPaid * rate) / 100` (if Partiellement payé)
- **`due(k,id)`**: What person owes
  - Mechanic: `commissions - payouts_made` (the mechanic does NOT pay the apprentice)
  - Apprentice: `wage_accumulated - payouts_received` (paid 100% by the workshop)

**Règle métier (V2, confirmée par le gérant) :**
- Le mécanicien est payé au **pourcentage** de ses ordres (`comm`).
- L'apprenti est payé **à 100 % par l'atelier** (tarif journalier × jours pointés).
- **Aucune retenue** sur la commission du mécanicien pour l'apprenti (l'ancienne règle « 50 % du tarif jour retenu au mécanicien » est supprimée).
- Le champ `mechPart` reste dans le schéma pour la compatibilité des anciennes sauvegardes (JSON de `carlab-atelier.html`) mais est **ignoré dans tous les calculs**.
- `mechId` sur un jour pointé = purement informatif (avec qui l'apprenti a travaillé).

### Cash KPIs
```
Enc = sum(paid orders prices) + sum(partially paid amounts)
Cm = commissions mécaniciens = sum(comm())
Sal = salaires apprentis = sum(apprentice daily rates)   // payés par l'atelier
Payouts = total registered payouts (primes/montants versés mécano ou apprenti)
Reste atelier = enc - cm - sal
```

**Formule correcte :** `Reste atelier = enc - cm - sal`
- `payouts` = versements enregistrés (mécano ou apprenti) : ils ne changent pas la marge de l'atelier, ils soldent les dettes déjà comptées dans `cm` et `sal` (utilisés dans `due()`). Ne PAS les retrancher du reste atelier (double comptage).
- Exemple : ordre 20 000 DA, mécanicien 35 %, apprenti 1 200 DA/jour → `enc = 20000`, `cm = 7000`, `sal = 1200` → reste atelier **11 800 DA**.

### Apprentice Work Days
- `days` record: `{rate: daily_rate, mechId: "mechanic he worked with"}` (plus legacy `mechPart`, ignored)
- The workshop pays the apprentice's daily rate in full; no deduction from the mechanic.
- Note: `carlab-atelier.html` (legacy) still contains the old 50 % split rule; it is the historical reference only.

## Data Model
```
mechanics:  {id, name, rate}          // % commission per order
orders:     {id, date, plate, vehicle, client, type, price, mechId, rate, status, amountPaid}
apprentices:{id, name, daily, mechId} // daily rate, optional assigned mechanician
payouts:    {id, mechId?, apprId?, amount, date, note}   // payments made
days:       {id, apprId, date, rate, mechId, mechPart}   // check-in records (mechPart legacy, ignoré)
clients:    {id, name, phone}          // répertoire: auto-fed by orders, rename cascades into orders
vehicles:   {id, plate, model, clientId} // répertoire: plate is the strong key
```

## Répertoire (Clients / Véhicules)
- Registry auto-fed by order saves (`upsertClient`/`upsertVehicle`): first registration wins; corrections go through the Répertoire tab.
- Matching: `norm()` = trim + lowercase + collapse spaces (client names, models); `nplate()` = uppercase, strip spaces/dashes (plates). Répertoire stats match orders' free text via these keys.
- Renames cascade into past orders (client name; vehicle model/plate via Répertoire buttons). Editing an order renames the registry entry only when the old name has no other order (orphan-rename, no duplicates).
- Order form: datalists (client, model, plate). Typing a known plate autofills vehicle + client; a known model autofills the plate only when the match is unique.

## Testing
1. Open `carlab-atelier.html` in a browser
2. Data auto-loads on first visit
3. Navigate tabs: Orders, History, Team, Répertoire, Cash