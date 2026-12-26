# Prompt pour la prochaine session — CARLAB Atelier

Tu reprends le développement de **CARLAB Atelier** dans `C:\Users\Pc Bridge\Downloads\CarlabHtml-master\CarlabHtml-master` (branche `Dev-V2`).

## Contexte du projet

- Application de gestion d'atelier garage, **web app locale mono-PC** : React 19 + TypeScript + Vite 8 + Tailwind v4 + Chart.js côté front ; Hono 5 + `@hono/node-server` + SQLite natif Node (`node:sqlite`) côté serveur.
- Prérequis runtime : **Node.js 24+**. Version actuelle : **`1.0.0`** (première version stable, service Windows installé et vérifié).
- Règles métier importantes (ne pas casser) :
  - Mécanicien payé au pourcentage de ses ordres (`comm`), apprenti payé 100 % par l'atelier, aucune retenue (`mechPart` ignoré, `@deprecated`).
  - `reste atelier = encaissé − commissions − salaires`.
  - Acomptes/avances : globaux, sans plafond, jamais déduits automatiquement ; imputation **manuelle** seulement (`imputations`), `due = acquis − versements − imputations`, `solde net = acquis − versements − acomptes` inchangé par imputation.
  - Trésorerie disponible = encaissé − tous les versements/acomptes.
- **Ne jamais modifier ni committer `carlab-atelier.html`** (ancienne version HTML, modifications utilisateur non commitées). Vérifier `git status` avant chaque commit et ne stager que les fichiers voulus.
- Un commit par fonctionnalité/phase, uniquement quand `npx tsc --noEmit`, `npm test` et `npm run build` sont verts. UI en français.

## Ce qui a été fait

### 0.2.0 — socle données robuste + mode web production + PWA

- Base dans `%LOCALAPPDATA%\CARLAB-Atelier\` (surcharge `CARLAB_DATA_DIR` / `CARLAB_DB`). **Ne jamais toucher à `%LOCALAPPDATA%\CARLAB`** (autre application CARLAB sur ce poste).
- Reprise auto de l'ancienne base du dépôt `data/carlab.db` ; SQLite WAL, `busy_timeout`, migrations `PRAGMA user_version` (`SCHEMA_VERSION=1`), sauvegarde pré-migration, `PRAGMA integrity_check`, verrou `carlab.lock`.
- Sauvegardes `VACUUM INTO` au démarrage + toutes les 6 h, rotation 30, API `/api/backups` + restauration, modale **Sauvegardes**.
- Hono sert `dist/` + API sur `http://127.0.0.1:3001` (`npm run build && npm start`), PWA (manifest, service worker, icônes).

### 0.3.0 — Service Windows, paquet autonome, cache PWA estampillé

- **Service Windows** : `scripts/service/install-service.ps1`, `uninstall-service.ps1`, `carlab-service.ps1` (WinSW v2.15.0 vérifié SHA256, service `CARLAB-Atelier` sous LocalSystem, données dans `C:\ProgramData\CARLAB-Atelier`, reprise auto de `%LOCALAPPDATA%\CARLAB-Atelier`, logs rotatifs, attente de `/api/health`). Doc : `docs/SERVICE-WINDOWS.md`.
- **Packaging** : `npm run package` / `npm run package:zip` → `release/CARLAB-Atelier/` (`node.exe` Node 24 embarqué + `server.mjs` compilé par esbuild via `scripts/build-server.mjs` + `dist/` + scripts service + docs, ~90 Mo). Testé : le paquet démarre seul, initialise la base, sauvegarde, sert la PWA.
- **PWA / cache** : `dist/sw.js` estampillé par `scripts/stamp-sw.mjs` (hash du contenu de `dist/`), plus besoin d'incrémenter `CACHE` à la main.
- `server/index.ts` résout `dist/` à côté du serveur compilé (indépendamment du cwd).
- Tests : **10 fichiers, 80/80 verts**.

### 1.0.0 — validation de la version stable

- `package.json` en `1.0.0`, paquet `release/CARLAB-Atelier-1.0.0-win-x64.zip`, tag git `v1.0.0`.
- Service Windows `CARLAB-Atelier` installé et testé sur le poste : `Running`, démarrage `Automatic`, compte `LocalSystem`, données dans `C:\ProgramData\CARLAB-Atelier`, 83 ordres repris, sauvegarde de démarrage créée, PWA active (`sw: activated`, zéro erreur console).
- Périmètre 1.0 : web app locale mono-PC, mono-utilisateur, mono-onglet.

## Backlog prioritaire pour la suite

1. `PUT /api/state` : contrôle de version (éviter l'écrasement entre deux onglets).
2. Logs applicatifs (en plus des logs stdout/WinSW).
3. Modales maison à la place des `confirm()`/`prompt()` restants (Équipe, Répertoire, Trésorerie, App).
4. Nettoyages : `STATUS_BADGE` mort, `vehicle-db/` (32 Mo) suivi git, libellé « Marge » → « Marge théorique », snapshot non-régression SEED.
5. Option : raccourci PWA / navigateur créé par l'installateur ; option LAN (auth + HTTPS) ultérieure.

## Commandes utiles

```bash
npx tsc --noEmit
npm test
npm run build
npm start            # prod : API + dist sur http://127.0.0.1:3001
npm run dev          # dev : Vite 5173 + API 3001 en watch
npm run package      # paquet Windows autonome dans release/CARLAB-Atelier
npm run package:zip  # idem + archive ZIP
```

Base locale actuelle (dev) : `%LOCALAPPDATA%\CARLAB-Atelier\carlab.db` (+ `backups/`, `carlab.lock`).
Service Windows (exploitation) : `C:\ProgramData\CARLAB-Atelier\`.
Ne jamais toucher à `%LOCALAPPDATA%\CARLAB` (autre application).
