# Prompt pour la prochaine session — CARLAB Atelier

Tu reprends le développement de **CARLAB Atelier** dans `C:\Users\Pc Bridge\Downloads\CarlabHtml-master\CarlabHtml-master` (branche `Dev-V2`).

## Contexte du projet

- Application de gestion d'atelier garage, **web app locale mono-PC** : React 19 + TypeScript + Vite 8 + Tailwind v4 + Chart.js côté front ; Hono 5 + `@hono/node-server` + SQLite natif Node (`node:sqlite`) côté serveur.
- Prérequis runtime : **Node.js 24+**. Version actuelle : `0.2.0`.
- Règles métier importantes (ne pas casser) :
  - Mécanicien payé au pourcentage de ses ordres (`comm`), apprenti payé 100 % par l'atelier, aucune retenue (`mechPart` ignoré, `@deprecated`).
  - `reste atelier = encaissé − commissions − salaires`.
  - Acomptes/avances : globaux, sans plafond, jamais déduits automatiquement ; imputation **manuelle** seulement (`imputations`), `due = acquis − versements − imputations`, `solde net = acquis − versements − acomptes` inchangé par imputation.
  - Trésorerie disponible = encaissé − tous les versements/acomptes.
- **Ne jamais modifier ni committer `carlab-atelier.html`** (ancienne version HTML, modifications utilisateur non commitées). Vérifier `git status` avant chaque commit et ne stager que les fichiers voulus.
- Un commit par fonctionnalité/phase, uniquement quand `npx tsc --noEmit`, `npm test` et `npm run build` sont verts. UI en français.

## Ce qui vient d'être fait (session précédente)

- **Socle données robuste** :
  - Base déplacée dans `%LOCALAPPDATA%\CARLAB-Atelier\` (macOS/Linux : dossiers équivalents), surchargeable par `CARLAB_DATA_DIR` / `CARLAB_DB`. **Attention : `%LOCALAPPDATA%\CARLAB` appartient à une autre application CARLAB sur ce poste — ne jamais y toucher.**
  - Reprise automatique de l'ancienne base du dépôt `data/carlab.db` (avec `-wal`/`-shm`) au premier lancement si la nouvelle base n'existe pas.
  - SQLite : WAL, `busy_timeout=5000`, `synchronous=NORMAL`, migrations numérotées (`PRAGMA user_version`, `SCHEMA_VERSION=1` dans `server/db.ts`), sauvegarde `carlab-pre-migration-*.db` avant migration d'une base existante, `PRAGMA integrity_check` à l'ouverture (refuse une base corrompue).
  - Verrou d'instance unique `carlab.lock` (PID, reprise d'un verrou mort, `CARLAB_NO_LOCK=1` pour outils/tests).
  - Sauvegardes : `VACUUM INTO` au démarrage + toutes les 6 h, rotation 30 (les pré-migrations sont conservées), création/liste/restauration via API (`/api/backups`) et modale **Sauvegardes** dans la barre de navigation (confirmation en deux temps, sauvegarde de sécurité avant restauration, rechargement de l'état côté front).
  - `server/import.ts` utilise désormais `resolveDbPath()`.
- **Mode production web app** :
  - Hono sert `dist/` + manifest + icônes + service worker sur le même port que l'API (`http://127.0.0.1:3001`), fallback SPA, cache immutable pour `/assets/`, 404 pour assets manquants, `/api/*` inchangé.
  - `npm run build && npm start` sert l'app complète.
  - PWA : `public/manifest.webmanifest`, `public/sw.js` (précache statique, network-first sur navigation, **jamais de cache sur `/api/*`**), icônes générées par `scripts/generate-icons.mjs` (`public/icons/`), enregistrement du SW uniquement en `import.meta.env.PROD` dans `src/main.tsx`. Vérifié dans le navigateur : SW `activated`, manifest OK, zéro erreur console, app installable.
- **Docs/tests** : `README.md` créé (usage, données, API, structure, PWA) ; `tests/ops.test.ts` ajouté ; **10 fichiers de tests, 80/80 verts** ; `tsc` et build OK.
- **Vérifié en réel** : démarrage prod, reprise de l'ancienne base + migration + sauvegarde pré-migration, reprise après verrou mort, modale Sauvegardes (création + restauration), service worker sans cache API. Base de démo nettoyée (83 ordres, 27 versements, 0 imputation). Le serveur `npm start` peut être laissé tourner sur `http://127.0.0.1:3001`.

## Objectif de la prochaine session

Finaliser l'exploitation « web app locale » sur Windows, sans casser le mode développement :

1. **Service Windows** (priorité) :
   - Fournir une solution simple et reproductible (WinSW ou NSSM, ou script PowerShell d'installation qui télécharge/vérifie l'outil) pour lancer `server/index.ts` en service : démarrage automatique au boot, redémarrage en cas de crash, arrêt propre (SIGTERM/fermeture), logs rotatifs.
   - **Attention au dossier de données** : un service tournant sous `LocalSystem` n'a pas le même `%LOCALAPPDATA%` que l'utilisateur. Choisir explicitement un emplacement stable (par ex. `C:\ProgramData\CARLAB-Atelier` avec `CARLAB_DATA_DIR` défini dans le service, ou compte de service dédié), prévoir la reprise des données existantes de `%LOCALAPPDATA%\CARLAB-Atelier` sans rien perdre, et documenter.
   - Fournir les scripts d'installation/désinstallation/start/stop/status et vérifier que l'app reste accessible sur `http://127.0.0.1:3001`.
   - Documenter dans le README (section Service Windows) et ajouter éventuellement un script de vérification.
2. **Packaging / installation** :
   - Évaluer comment livrer l'app sur un poste sans dépôt ni `npm install` : soit script d'installation (Node 24 + build + service), soit serveur compilé en exécutable autonome (Node SEA) avec `dist/` embarqué ou copié. Ne pas réécrire le serveur en Rust/Tauri/Electron : la direction retenue est la web app locale.
   - Prévoir création d'un raccourci/icône PWA ou d'un raccourci navigateur vers `http://127.0.0.1:3001`.
3. **Finitions techniques** (si le temps le permet) :
   - Vérifier la mise à jour du service worker lors d'une nouvelle version (stratégie de cache, éventuel rechargement propre).
   - Éventuel contrôle de version sur `PUT /api/state` (éviter l'écrasement entre deux onglets) et journal de logs applicatif.
   - Remplacer les `confirm()`/`prompt()` restants par des modales maison (Équipe, Répertoire, Trésorerie, App) — backlog UI.
   - Compléter la doc d'exploitation (sauvegardes, restauration, logs, dépannage).
4. **Validation finale** : `npx tsc --noEmit`, `npm test`, `npm run build`, test réel en mode prod (et mode dev), puis commit(s) sur `Dev-V2` **sans `carlab-atelier.html`**.

## Commandes utiles

```bash
npx tsc --noEmit
npm test
npm run build
npm start            # prod : API + dist sur http://127.0.0.1:3001
npm run dev          # dev : Vite 5173 + API 3001 en watch
```

Base locale actuelle : `%LOCALAPPDATA%\CARLAB-Atelier\carlab.db` (+ `backups/`, `carlab.lock`).
Ne jamais toucher à `%LOCALAPPDATA%\CARLAB` (autre application).
