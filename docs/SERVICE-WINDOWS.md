# Service Windows — CARLAB Atelier

Le serveur CARLAB Atelier peut tourner comme **service Windows** (via [WinSW](https://github.com/winsw/winsw)) : démarrage automatique au boot, redémarrage en cas de crash, arrêt propre, logs rotatifs. L'application reste accessible sur `http://127.0.0.1:3001`.

## Construire le paquet de distribution (sur la machine de dev)

Prérequis : Node.js 24+, dépôt installé (`npm install`), et PowerShell disponible.

```powershell
npm run package        # → release\CARLAB-Atelier\ (dossier prêt à copier)
npm run package:zip    # → release\CARLAB-Atelier-<version>-win-x64.zip
```

Cette commande enchaîne :

1. `build` : `tsc --noEmit`, `vite build` → `dist/`, puis estampillage de `dist/sw.js` avec un identifiant de cache dérivé du contenu (`scripts/stamp-sw.mjs`). Chaque nouveau build invalide ainsi l'ancien cache PWA.
2. `build:server` : compilation de `server/index.ts` en un seul fichier `dist-server/server.mjs` (esbuild, ESM, Node 24).
3. Assemblage de `release\CARLAB-Atelier\` :

| Fichier | Rôle |
|---|---|
| `node.exe` | Runtime Node.js 24 embarqué (copie de celui qui exécute le packaging) |
| `server.mjs` | Serveur Hono + SQLite + logique domaine, autonome |
| `dist/` | Front React/Tailwind, PWA (manifest, service worker estampillé, icônes) |
| `install-service.ps1` | Installation/mise à jour du service |
| `uninstall-service.ps1` | Désinstallation |
| `carlab-service.ps1` | Gestion courante : `status`, `start`, `stop`, `restart`, `logs` |
| `README.md`, `SERVICE-WINDOWS.md`, `VERSION.txt` | Documentation et version |

Le paquet complet pèse ~90 Mo (essentiellement `node.exe`). `WinSW` n'est pas embarqué : il est téléchargé et vérifié (SHA256) à l'installation, ou peut être fourni à côté sous le nom `CARLAB-Atelier.exe` / `WinSW.exe`.

## Installer sur un poste cible

1. Copier le dossier `release\CARLAB-Atelier\` sur le poste (par ex. dans `C:\Temp\CARLAB-Atelier\`).
2. Ouvrir **PowerShell en administrateur** et se placer dans ce dossier.
3. Optionnel : simuler l'installation sans rien modifier :

   ```powershell
   .\install-service.ps1 -DryRun
   ```

4. Installer et démarrer le service :

   ```powershell
   .\install-service.ps1
   ```

   Le script :
   - vérifie Node 24+ (`node.exe` du paquet par défaut, ou `-NodeExe`) ;
   - crée le dossier de données `C:\ProgramData\CARLAB-Atelier\` et `logs\` ;
   - **reprend automatiquement** les données existantes de `%LOCALAPPDATA%\CARLAB-Atelier\` (`carlab.db`, `-wal`, `-shm` et `backups\`) si la base cible n'existe pas encore ;
   - donne les droits complets à `SYSTEM` et aux administrateurs sur le dossier de données (le service tourne sous `LocalSystem`) ;
   - copie les fichiers dans `C:\Program Files\CARLAB-Atelier\` (ou `-InstallDir`), récupère WinSW si nécessaire, écrit `CARLAB-Atelier.xml` et enregistre le service ;
   - démarre le service et attend que `http://127.0.0.1:3001/api/health` réponde `200`.

5. Ouvrir `http://127.0.0.1:3001` dans Chrome/Edge et installer la PWA (icône dans la barre d'adresse).

### Paramètres utiles

| Paramètre | Défaut | Rôle |
|---|---|---|
| `-InstallDir` | `%ProgramFiles%\CARLAB-Atelier` | Dossier d'installation |
| `-DataDir` | `%ProgramData%\CARLAB-Atelier` | Dossier de données (base, sauvegardes, logs) |
| `-UserDataDir` | `%LOCALAPPDATA%\CARLAB-Atelier` | Source de la reprise éventuelle des données |
| `-Port` | `3001` | Port HTTP local |
| `-SourceDir` | dossier du script | Dossier du paquet |
| `-NodeExe` | `node.exe` du paquet | Runtime alternatif |
| `-NoStart` | — | Installe sans démarrer |
| `-DryRun` | — | Affiche le plan et le XML du service sans rien modifier |

> **Pourquoi `C:\ProgramData` par défaut ?** Un service tournant sous `LocalSystem` n'utilise pas le `%LOCALAPPDATA%` de l'utilisateur connecté. On fixe donc `CARLAB_DATA_DIR` dans la configuration du service vers un emplacement stable, accessible à tous les comptes, et distinct de `%LOCALAPPDATA%\CARLAB` (autre application sur ce poste).

## Gestion du service

Depuis `C:\Program Files\CARLAB-Atelier\` (ou depuis le paquet) :

```powershell
.\carlab-service.ps1 status     # état du service + /api/health + URL
.\carlab-service.ps1 start      # démarre (admin)
.\carlab-service.ps1 stop       # arrête (admin)
.\carlab-service.ps1 restart    # redémarre (admin)
.\carlab-service.ps1 logs       # derniers logs WinSW (6 fichiers, 40 dernières lignes)
```

Commandes Windows natives équivalentes : `Get-Service CARLAB-Atelier`, `sc.exe start|stop CARLAB-Atelier`.

## Logs

Dans `C:\ProgramData\CARLAB-Atelier\logs\` : fichiers `.log` de WinSW, rotation par taille (10 Mo × 8 fichiers). On y trouve les logs du wrapper et la sortie du serveur (démarrage, reprise de base, sauvegardes, erreurs).

## Mise à jour de l'application

1. Reconstruire le paquet sur la machine de dev (`npm run package`).
2. Copier le nouveau paquet sur le poste cible, puis en PowerShell admin :

   ```powershell
   .\install-service.ps1
   ```

   Le script arrête et retire l'ancien service, remplace `server.mjs` et `dist/` dans `C:\Program Files\CARLAB-Atelier\`, conserve le dossier de données et redémarre.
3. Le service worker est estampillé avec un nouvel identifiant de cache : au prochain chargement, la nouvelle version du front remplace l'ancienne. Si un onglet reste ouvert sur l'ancienne version, un rechargement (F5) suffit.

Les données ne sont jamais dans `Program Files` : mises à jour et désinstallation ne les touchent pas.

## Sauvegardes et restauration

- Sauvegardes automatiques (`VACUUM INTO`) au démarrage du service puis toutes les 6 heures, dans `C:\ProgramData\CARLAB-Atelier\backups\` (rotation 30, pré-migrations conservées).
- Sauvegarde manuelle et restauration depuis l'app : bouton **Sauvegardes** dans la barre de navigation.
- Sauvegarde complète hors poste : copier le contenu de `C:\ProgramData\CARLAB-Atelier\backups\` ou exporter en JSON depuis l'app.
- Restauration hors app : arrêter le service (`.\carlab-service.ps1 stop`), remplacer `carlab.db` (en supprimant `carlab.db-wal` / `-shm`) par le fichier `.db` choisi dans `backups\`, puis redémarrer le service.

## Désinstallation

En PowerShell administrateur :

```powershell
.\uninstall-service.ps1                # retire le service et Program Files, CONSERVE les données
.\uninstall-service.ps1 -RemoveData    # supprime aussi C:\ProgramData\CARLAB-Atelier
.\uninstall-service.ps1 -DryRun        # simulation
```

## Dépannage

| Symptôme | Pistes |
|---|---|
| Le service ne démarre pas | `carlab-service.ps1 logs` ; vérifier `C:\ProgramData\CARLAB-Atelier\logs\` ; lancer le serveur à la main : `& 'C:\Program Files\CARLAB-Atelier\node.exe' 'C:\Program Files\CARLAB-Atelier\server.mjs'` avec `CARLAB_DATA_DIR` défini |
| `API injoignable` | Port déjà utilisé ? `Get-NetTCPConnection -LocalPort 3001` ; relancer l'installation avec `-Port 3002` |
| « Base déjà utilisée par un autre processus » | Un autre serveur tourne sur la même base (ex. un `npm start` manuel). L'arrêter ; le verrou `carlab.lock` est libéré automatiquement si le processus est mort |
| « Base corrompue » | Le serveur refuse d'écraser une base corrompue. Arrêter le service et restaurer la dernière sauvegarde de `backups\` (voir ci-dessus) |
| `/api/health` répond mais la page est blanche | Vérifier que `dist\index.html` est bien présent dans `C:\Program Files\CARLAB-Atelier\dist\` et regarder la console du navigateur |
| Dossier de données introuvable | Le service utilise `C:\ProgramData\CARLAB-Atelier` (variable `CARLAB_DATA_DIR` du service). En lancement manuel, le défaut est `%LOCALAPPDATA%\CARLAB-Atelier` |
