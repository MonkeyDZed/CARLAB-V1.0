# Historique des versions — CARLAB Atelier

Toutes les évolutions notables de l'application sont consignées dans ce fichier.

Format inspiré de [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/) ; le versionnage suit
[SemVer](https://semver.org/lang/fr/) : `MAJEUR.MINEUR.CORRECTIF`.
Chaque version publiée est marquée par un tag git `vX.Y.Z`.

**Règle d'entretien** : à chaque changement notable, ajouter une entrée dans `[Non publié]`
(`Ajouté`, `Modifié`, `Corrigé`, `Sécurité`) ; au moment de publier, renommer la section avec
le numéro de version et la date (`AAAA-MM-JJ`), puis poser le tag git correspondant.

## [Non publié]

- Rien pour l'instant.

## [1.0.0] — 2026-12-26

Première version stable : web app locale mono-PC, mono-utilisateur, mono-onglet.

### Ajouté
- **Service Windows** `CARLAB-Atelier` (WinSW v2.15.0 vérifié SHA256) : démarrage automatique,
  redémarrage sur crash, arrêt propre, logs rotatifs ; installer / uninstaller / gestion courante
  (`scripts/service/`), documentation `docs/SERVICE-WINDOWS.md`.
- **Paquet Windows autonome** : `npm run package` / `npm run package:zip` →
  `release/CARLAB-Atelier/` et `release/CARLAB-Atelier-<version>-win-x64.zip` (~90 Mo) avec
  `node.exe` (Node 24), `server.mjs` compilé par esbuild, `dist/`, scripts de service et docs.
- **Données dans `C:\ProgramData\CARLAB-Atelier`** pour le service Windows : reprise automatique
  des données de `%LOCALAPPDATA%\CARLAB-Atelier` à l'installation, droits `SYSTEM` + administrateurs.
- **Cache PWA estampillé** automatiquement par `scripts/stamp-sw.mjs` (hash du contenu de `dist/`).
- Versionnement sémantique de l'application et présente historique.

### Vérifié
- `npx tsc --noEmit` OK, `npm test` 10 fichiers / 80 tests verts, `npm run build` OK.
- Service réel : `Running`, démarrage `Automatic`, compte `LocalSystem`, `/api/health` OK,
  83 ordres repris, sauvegarde de démarrage créée, PWA active (`sw: activated`, 0 erreur console).

## [0.3.0] — 2026-12-26

### Ajouté
- Paquet de distribution Windows autonome et scripts de service Windows.
- `npm run build:server` (compilation du serveur Hono en un fichier ESM).
- Estampillage automatique du service worker (`scripts/stamp-sw.mjs`).

### Modifié
- Le serveur résout `dist/` aussi à côté du serveur compilé (indépendamment du dossier courant).
- `.gitignore` : `dist-server/`, `release/`.

## [0.2.0] — 2026-12-24

### Ajouté
- **Socle de robustesse des données** :
  - base déplacée dans `%LOCALAPPDATA%\CARLAB-Atelier` (macOS/Linux : dossiers équivalents),
    surchargeable par `CARLAB_DATA_DIR` / `CARLAB_DB` ; `%LOCALAPPDATA%\CARLAB` (autre
    application présente sur le poste) volontairement laissé intact ;
  - reprise automatique de l'ancienne base du dépôt `data/carlab.db` (avec `-wal`/`-shm`) ;
  - migrations numérotées (`PRAGMA user_version`, `SCHEMA_VERSION`), sauvegarde
    `carlab-pre-migration-*.db` avant migration, contrôle `PRAGMA integrity_check` à l'ouverture ;
  - verrou d'instance unique `carlab.lock` (reprise d'un verrou laissé par un processus mort) ;
  - sauvegardes `VACUUM INTO` au démarrage + toutes les 6 h, rotation 30 (pré-migrations
    conservées), API `/api/backups` (liste, création, restauration avec filet de sécurité) et
    modale **Sauvegardes** dans l'application.
- **Mode production web** : Hono sert l'API, `dist/`, le manifest, les icônes et le service
  worker sur `http://127.0.0.1:3001` avec fallback SPA et règles de cache adaptées.
- **PWA** : manifest, service worker (précache statique, network-first sur navigation, jamais de
  cache sur `/api/*`), icônes PNG générées par `scripts/generate-icons.mjs`, enregistrement du
  service worker uniquement en production.
- `README.md`, `tests/ops.test.ts` (chemins, reprise legacy, verrou, migrations/intégrité,
  sauvegardes/API, service statique).

## Historique antérieur (avant versionnement sémantique)

### 2026-12-24 — Application React complète
- **Phase 0–3** : passage à une application full-stack locale React 19 + Vite + Tailwind v4 +
  Hono + SQLite natif (`node:sqlite`), avec parité fonctionnelle avec l'ancien fichier HTML.
- **Règle métier** : apprenti payé à 100 % par l'atelier, plus aucune retenue sur la commission
  du mécanicien (`mechPart` ignoré) ; `reste atelier = encaissé − commissions − salaires`.
- **Tableau de bord** et finitions UI (accessibilité, responsive).
- **Équipe** : le choix du mécanicien est retiré au pointage d'une journée d'apprenti.
- **Acomptes / avances** : avances globales mécaniciens et apprentis, sans plafond, jamais
  déduites automatiquement ; imputation manuelle uniquement ; relevé de compte
  (`due = acquis − versements − imputations`, solde net inchangé par imputation).

### 2026-12-08 — Statistiques et catalogue véhicules
- Onglet **Statistiques** (Chart.js hors ligne) : évolution du chiffre d'affaires, commissions
  par mécanicien, productivité, meilleurs clients et fidélité.
- **Catalogue véhicules** (marché algérien) : ~6 700 marques/modèles injectés dans
  l'autocomplétion, à partir de sources publiques (NHTSA/EPA/VehiclesDB/GitHub/Wikidata/Wikipedia).

### 2026-12-01 — Répertoire clients / véhicules
- Onglet **Répertoire** : registre alimenté automatiquement par les ordres, autocomplétion,
  auto-remplissage à la saisie d'une plaque connue, migration v3 (backfill depuis les ordres),
  correction du rendu initial au changement de version de données.

### 2026-11-05 — Version HTML d'origine
- `carlab-atelier.html` : première version complète (fichier unique HTML/CSS/JS, stockage
  `localStorage`), corrections du reste atelier, date de paiement, sauvegarde automatique et
  indicateur UI. Conservé comme référence historique.

[Non publié]: https://github.com/MonkeyDZed/CARLAB-V1.0/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/MonkeyDZed/CARLAB-V1.0/releases/tag/v1.0.0
[0.3.0]: https://github.com/MonkeyDZed/CARLAB-V1.0/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/MonkeyDZed/CARLAB-V1.0/releases/tag/v0.2.0
