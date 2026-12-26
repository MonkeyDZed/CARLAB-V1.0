# CARLAB Atelier

Application de gestion d'atelier garage (mono-PC) : ordres de réparation, historique, équipe, répertoire clients/véhicules, trésorerie (commissions, salaires, acomptes/imputations, relevés de compte), statistiques et tableau de bord.

- **Front** : React 19, TypeScript, Vite 8, Tailwind CSS v4, Chart.js.
- **API** : Hono 5 + `@hono/node-server`, servie sur `127.0.0.1`.
- **Base** : SQLite natif Node (`node:sqlite`), mode WAL.
- **PWA** : installable depuis Chrome/Edge (manifest + service worker limité aux fichiers statiques, jamais à `/api/*`).

Version stable actuelle : **1.0.0** (web app locale mono-PC + service Windows). Historique des versions : [`CHANGELOG.md`](CHANGELOG.md).

## Démarrage en développement

Prérequis : **Node.js 24+** (pour `node:sqlite`).

```bash
npm install
npm run dev
```

- Front Vite : http://localhost:5173 (proxy `/api` vers `127.0.0.1:3001`).
- API Hono : http://127.0.0.1:3001.

## Mode production local (web app)

```bash
npm run build
npm start
```

Hono sert désormais **tout sur un seul port** : l'API `/api/*`, le front construit dans `dist/`, le manifest, les icônes et le service worker, avec fallback SPA.

- Ouvrir http://127.0.0.1:3001.
- Dans Chrome/Edge, l'app propose de l'**installer** (icône d'installation dans la barre d'adresse) : fenêtre dédiée, icône menu Démarrer.
- `npm run preview` reste disponible pour prévisualiser `dist/` seul via Vite.

### Service Windows (exploitation)

Pour un fonctionnement permanent sur un poste Windows, l'application peut être installée comme **service Windows** avec `node.exe` embarqué (aucun dépôt ni `npm install` sur le poste cible) :

```powershell
npm run package        # → release\CARLAB-Atelier\ (ou npm run package:zip)
# Sur le poste cible, en PowerShell administrateur, depuis le dossier du paquet :
.\install-service.ps1
```

Le paquet contient `node.exe`, `server.mjs` (serveur compilé), `dist/`, les scripts d'installation/désinstallation/gestion et la documentation. Le service tourne sous `LocalSystem`, stocke ses données dans `C:\ProgramData\CARLAB-Atelier\` (reprise automatique des données existantes de `%LOCALAPPDATA%\CARLAB-Atelier\`) et ses logs dans `logs\`. Détails, mise à jour, dépannage : **[`docs/SERVICE-WINDOWS.md`](docs/SERVICE-WINDOWS.md)**.

> Sur un autre appareil du réseau local, la PWA nécessiterait HTTPS et une authentification : non inclus pour l'instant (voir « Suite »).

## Données et sauvegardes

### Emplacement

Hors du dossier du projet, pour survivre aux mises à jour et ne pas écrire dans `Program Files` :

| Système | Dossier par défaut |
|---|---|
| Windows | `%LOCALAPPDATA%\CARLAB-Atelier\` |
| macOS | `~/Library/Application Support/CARLAB-Atelier/` |
| Linux | `~/.local/share/CARLAB-Atelier/` (ou `$XDG_DATA_HOME/CARLAB-Atelier/`) |

Fichiers : `carlab.db` (+ `-wal`, `-shm`), `backups/`, `carlab.lock`.

> `%LOCALAPPDATA%\CARLAB` est déjà utilisé par une autre application CARLAB sur ce poste : le dossier `CARLAB-Atelier` est volontairement distinct pour ne jamais écraser ses données.

Surcharges utiles :

- `CARLAB_DATA_DIR` : dossier de données complet.
- `CARLAB_DB` : chemin exact du fichier SQLite.
- `CARLAB_NO_LOCK=1` : désactive le verrou d'instance unique (outils/tests).
- `PORT` : port HTTP (3001 par défaut).

**Reprise automatique** : au premier lancement, si la nouvelle base n'existe pas et que l'ancienne base locale du dépôt `data/carlab.db` existe, elle est copiée (avec `-wal`/`-shm`) vers le dossier de données. Sinon, si `data/carlab_v1.json` existe, il est importé ; sinon le jeu de démonstration est chargé.

### Robustesse SQLite

- **WAL**, `busy_timeout = 5000`, `synchronous = NORMAL`.
- **Migrations numérotées** (`PRAGMA user_version`, `SCHEMA_VERSION` dans `server/db.ts`), exécutées en transaction. Une sauvegarde `carlab-pre-migration-*.db` est créée automatiquement avant toute migration d'une base existante.
- **Contrôle d'intégrité** (`PRAGMA integrity_check`) à chaque ouverture : la base corrompue est refusée avec un message explicite, plutôt que d'être écrasée.
- **Verrou d'instance unique** (`carlab.lock` avec PID) : un second démarrage sur la même base est refusé ; un verrou laissé par un processus mort est repris automatiquement.
- **Sauvegardes automatiques** : au démarrage puis toutes les 6 heures via `VACUUM INTO` (copie cohérente même en WAL), rotation des 30 dernières dans `backups/`.
- **Sauvegarde manuelle et restauration** depuis l'app : bouton **Sauvegardes** dans la barre de navigation → « Sauvegarder maintenant », liste des sauvegardes, « Restaurer » avec confirmation en deux temps. Une sauvegarde de sécurité de l'état courant est créée avant chaque restauration.
- **Export / import JSON** toujours disponibles (boutons Exporter / Importer).
- **`npm run import -- <fichier.json>`** remplace la base courante (dans le dossier de données par défaut ou `CARLAB_DB`).

### API

| Route | Rôle |
|---|---|
| `GET /api/health` | `{ ok, version }` (version du schéma de données en base) |
| `GET /api/state` | état complet |
| `PUT /api/state` | remplace l'état (normalisation + transaction) |
| `GET /api/export` | sauvegarde JSON téléchargeable |
| `GET /api/backups` | `{ dir, backups: [{ name, size, createdAt }] }` |
| `POST /api/backups` | crée une sauvegarde immédiate |
| `POST /api/backups/restore` | `{ name }` : restaure une sauvegarde (filet de sécurité créé avant) |

## Scripts

| Commande | Effet |
|---|---|
| `npm run dev` | Vite (5173) + API en watch (3001) |
| `npm run dev:web` / `npm run dev:api` | Front seul / API seule |
| `npm run build` | `tsc --noEmit` + `vite build` → `dist/` + estampillage de `dist/sw.js` |
| `npm start` | Serveur Hono : API + `dist/` + sauvegardes auto |
| `npm run build:server` | Compile `server/index.ts` en `dist-server/server.mjs` (esbuild) |
| `npm run package` | Build complet + paquet Windows autonome `release/CARLAB-Atelier/` |
| `npm run package:zip` | Idem + archive `release/CARLAB-Atelier-<version>-win-x64.zip` |
| `npm run preview` | `vite preview` |
| `npm run import -- <fichier.json>` | Importe une sauvegarde JSON dans SQLite |
| `npm test` | Vitest (domaine, SQLite, API, sauvegardes, verrou, chemins) |
| `node scripts/generate-icons.mjs` | Régénère les icônes PNG de la PWA |

## Structure

```
src/domain/     logique métier pure (commission, acomptes, cash, dashboard, stats, ledger, migrate, seed…)
src/ui/         React : pages, composants, store (état global + sauvegarde différée PUT /api/state), api
server/         Hono + SQLite
  index.ts      démarrage : verrou, chemins, reprise legacy, seed, sauvegardes auto, arrêt propre
  app.ts        routes API + service statique dist/ et fallback SPA
  db.ts         schéma, migrations PRAGMA user_version, intégrité, read/writeState
  backup.ts     VACUUM INTO, liste, rotation, restauration
  paths.ts      chemins AppData / CARLAB_DATA_DIR / CARLAB_DB / reprise legacy
  lock.ts       verrou d'instance unique
  import.ts     import JSON en ligne de commande
public/         manifest PWA, service worker, icônes
scripts/        build-server, stamp-sw, package-release, generate-icons, service/ (WinSW + PowerShell)
docs/           SERVICE-WINDOWS.md, NEXT_SESSION_PROMPT.md
tests/          Vitest
```

## Point de vigilance PWA

Le service worker (`public/sw.js`) ne met **jamais** `/api/*` en cache : seuls les fichiers statiques sont mis en cache. Les navigations sont network-first pour toujours charger le dernier `index.html`, et `install`/`activate` utilisent `skipWaiting()` + `clients.claim()` pour prendre la main rapidement.

L'identifiant de cache (`CACHE = "carlab-static-…"`) est **estampillé automatiquement** par `npm run build` (`scripts/stamp-sw.mjs`) : il est dérivé d'un hash du contenu de `dist/`. Chaque nouveau build crée donc un nouveau cache et supprime l'ancien à l'activation. En développement (`npm run dev`), le service worker n'est pas enregistré.

## Suite

- Raccourci/icône PWA ou raccourci navigateur créés automatiquement par l'installateur.
- Installation guidée / vérification des prérequis renforcée.
- Option LAN (auth + HTTPS) ultérieure.
- Signature de code / mise à jour automatique si distribution externe.
