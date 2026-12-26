#Requires -Version 5.1
<#
  Installe (ou met à jour) CARLAB Atelier comme service Windows via WinSW.

  Prérequis : lancer ce script depuis le dossier de release (qui contient
  node.exe, server.mjs, dist/) dans un PowerShell administrateur.

  - Données par défaut : C:\ProgramData\CARLAB-Atelier (CARLAB_DATA_DIR du service).
  - Reprend automatiquement les données de %LOCALAPPDATA%\CARLAB-Atelier
    si la base cible n'existe pas encore (jamais %LOCALAPPDATA%\CARLAB).
#>
[CmdletBinding()]
param(
  [string]$InstallDir = (Join-Path $env:ProgramFiles 'CARLAB-Atelier'),
  [string]$DataDir = (Join-Path $env:ProgramData 'CARLAB-Atelier'),
  [int]$Port = 3001,
  [string]$UserDataDir = (Join-Path $env:LOCALAPPDATA 'CARLAB-Atelier'),
  [string]$SourceDir = '',
  [string]$NodeExe = '',
  [switch]$NoStart,
  [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
if (-not $SourceDir) { $SourceDir = Split-Path -Parent $MyInvocation.MyCommand.Path }
$ServiceName = 'CARLAB-Atelier'
$WinSWVersion = 'v2.15.0'
$WinSWUrl = "https://github.com/winsw/winsw/releases/download/$WinSWVersion/WinSW-x64.exe"
$WinSWSha256 = '224BC2A25E9A7897CD465FA77E1E042D8FE317E48AB45C6F8AE1F15452F8F99A'
$LogDir = Join-Path $DataDir 'logs'

function Test-Admin {
  $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
  $principal = New-Object Security.Principal.WindowsPrincipal($identity)
  return $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

function Escape-Xml([string]$Text) {
  return [System.Security.SecurityElement]::Escape($Text)
}

function New-ServiceXml {
  param(
    [string]$DataDir,
    [string]$LogDir,
    [int]$Port
  )
  $dataEsc = Escape-Xml $DataDir
  $logEsc = Escape-Xml $LogDir
  return @"
<service>
  <id>$ServiceName</id>
  <name>CARLAB Atelier (serveur web local)</name>
  <description>Serveur local CARLAB Atelier : API et interface web sur http://127.0.0.1:$Port</description>
  <executable>%BASE%\node.exe</executable>
  <arguments>server.mjs</arguments>
  <workingdirectory>%BASE%</workingdirectory>
  <env name="CARLAB_DATA_DIR" value="$dataEsc"/>
  <env name="PORT" value="$Port"/>
  <env name="NODE_ENV" value="production"/>
  <startmode>Automatic</startmode>
  <onfailure action="restart" delay="5 sec"/>
  <onfailure action="restart" delay="15 sec"/>
  <resetfailure>1 hour</resetfailure>
  <stoptimeout>15 sec</stoptimeout>
  <logpath>$logEsc</logpath>
  <log mode="roll-by-size">
    <sizeThreshold>10240</sizeThreshold>
    <keepFiles>8</keepFiles>
  </log>
</service>
"@
}

function Resolve-NodeSource {
  param([string]$SourceDir, [string]$NodeExe)
  $candidates = @()
  if ($NodeExe) { $candidates += $NodeExe }
  $candidates += (Join-Path $SourceDir 'node.exe')
  $cmd = Get-Command node.exe -ErrorAction SilentlyContinue
  if ($cmd) { $candidates += $cmd.Source }
  foreach ($candidate in $candidates) {
    if ($candidate -and (Test-Path -LiteralPath $candidate)) {
      return (Resolve-Path -LiteralPath $candidate).Path
    }
  }
  throw "node.exe introuvable (ni dans le package, ni avec -NodeExe, ni dans le PATH)."
}

$serverMjs = Join-Path $SourceDir 'server.mjs'
$distIndex = Join-Path $SourceDir 'dist\index.html'
if (-not $SourceDir -or -not (Test-Path -LiteralPath $serverMjs)) {
  throw "server.mjs introuvable dans '$SourceDir'. Lance ce script depuis le dossier de release (ou passe -SourceDir)."
}
if (-not (Test-Path -LiteralPath $distIndex)) {
  throw "dist\index.html introuvable dans '$SourceDir' : le front n'est pas construit."
}

$nodeSource = Resolve-NodeSource -SourceDir $SourceDir -NodeExe $NodeExe
& $nodeSource -e "if (parseInt(process.versions.node, 10) < 24) process.exit(1)"
if ($LASTEXITCODE -ne 0) {
  throw "Node.js 24+ est requis pour node:sqlite (trouvé : $nodeSource)."
}

$xml = New-ServiceXml -DataDir $DataDir -LogDir $LogDir -Port $Port
$sourceDb = Join-Path $UserDataDir 'carlab.db'
$targetDb = Join-Path $DataDir 'carlab.db'

if ($DryRun) {
  Write-Host "[DryRun] Installation simulee, aucune modification effectuee."
  Write-Host "  Source          : $SourceDir"
  Write-Host "  Installation    : $InstallDir"
  Write-Host "  Donnees         : $DataDir"
  Write-Host "  Logs            : $LogDir"
  Write-Host "  Port            : $Port"
  Write-Host "  Node            : $nodeSource"
  Write-Host "  Reprise donnees : $(if ((Test-Path -LiteralPath $sourceDb) -and -not (Test-Path -LiteralPath $targetDb)) { "OUI depuis $UserDataDir" } else { 'non necessaire' })"
  Write-Output '--- CARLAB-Atelier.xml ---'
  Write-Output $xml
  exit 0
}

if (-not (Test-Admin)) {
  throw "Droits administrateur requis. Ouvre PowerShell en tant qu'administrateur puis relance install-service.ps1."
}

# 1. Dossier de données + reprise éventuelle des données utilisateur.
New-Item -ItemType Directory -Force -Path $DataDir | Out-Null
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null

if ((Test-Path -LiteralPath $sourceDb) -and -not (Test-Path -LiteralPath $targetDb)) {
  $resolvedSource = (Resolve-Path -LiteralPath $UserDataDir).Path.TrimEnd('\')
  $resolvedTarget = (Resolve-Path -LiteralPath $DataDir).Path.TrimEnd('\')
  if ($resolvedSource -ieq $resolvedTarget) {
    Write-Host "Dossier de donnees deja en place : $DataDir"
  } else {
    Write-Host "Reprise des donnees existantes : $UserDataDir -> $DataDir"
    foreach ($file in @('carlab.db', 'carlab.db-wal', 'carlab.db-shm')) {
      $src = Join-Path $UserDataDir $file
      if (Test-Path -LiteralPath $src) {
        Copy-Item -LiteralPath $src -Destination (Join-Path $DataDir $file) -Force
      }
    }
    $srcBackups = Join-Path $UserDataDir 'backups'
    if (Test-Path -LiteralPath $srcBackups) {
      Copy-Item -LiteralPath $srcBackups -Destination (Join-Path $DataDir 'backups') -Recurse -Force
    }
  }
}

# Le service tourne sous LocalSystem : acces complet SYSTEM + Administrateurs.
& icacls.exe $DataDir /grant '*S-1-5-18:(OI)(CI)F' '*S-1-5-32-544:(OI)(CI)F' /T /C /Q | Out-Null
if ($LASTEXITCODE -ne 0) {
  Write-Warning "icacls a retourne le code $LASTEXITCODE : verifie les droits sur $DataDir."
}

# 2. Arret / retrait d'une eventuelle installation precedente.
$existing = Get-Service -Name $ServiceName -ErrorAction SilentlyContinue
if ($existing) {
  Write-Host "Service existant detecte : arret et remplacement..."
  if ($existing.Status -ne 'Stopped') {
    & sc.exe stop $ServiceName | Out-Null
    for ($i = 0; $i -lt 20; $i++) {
      Start-Sleep -Milliseconds 500
      $svc = Get-Service -Name $ServiceName -ErrorAction SilentlyContinue
      if (-not $svc -or $svc.Status -eq 'Stopped') { break }
    }
  }
  & sc.exe delete $ServiceName | Out-Null
  Start-Sleep -Seconds 1
}

# 3. Copie des fichiers dans le dossier d'installation.
New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
$srcFull = (Resolve-Path -LiteralPath $SourceDir).Path.TrimEnd('\')
$dstFull = (Resolve-Path -LiteralPath $InstallDir).Path.TrimEnd('\')

if ($srcFull -ine $dstFull) {
  Copy-Item -LiteralPath (Join-Path $SourceDir 'server.mjs') -Destination (Join-Path $InstallDir 'server.mjs') -Force
  $dstDist = Join-Path $InstallDir 'dist'
  if (Test-Path -LiteralPath $dstDist) { Remove-Item -LiteralPath $dstDist -Recurse -Force }
  Copy-Item -LiteralPath (Join-Path $SourceDir 'dist') -Destination $dstDist -Recurse -Force
  $installedNode = Join-Path $InstallDir 'node.exe'
  if ($nodeSource -ine $installedNode) {
    Copy-Item -LiteralPath $nodeSource -Destination $installedNode -Force
  }
  foreach ($extra in @('README.md', 'SERVICE-WINDOWS.md')) {
    $srcExtra = Join-Path $SourceDir $extra
    if (Test-Path -LiteralPath $srcExtra) {
      Copy-Item -LiteralPath $srcExtra -Destination (Join-Path $InstallDir $extra) -Force
    }
  }
}

# 4. WinSW (wrapper de service) : fourni dans le package, deja installe, ou telecharge.
$winswTarget = Join-Path $InstallDir "$ServiceName.exe"
$winswNamed = Join-Path $SourceDir "$ServiceName.exe"
$winswLocal = Join-Path $SourceDir 'WinSW.exe'
if (Test-Path -LiteralPath $winswNamed) {
  if ((Resolve-Path -LiteralPath $winswNamed).Path -ine $winswTarget) {
    Copy-Item -LiteralPath $winswNamed -Destination $winswTarget -Force
  }
} elseif (Test-Path -LiteralPath $winswLocal) {
  Copy-Item -LiteralPath $winswLocal -Destination $winswTarget -Force
} elseif (-not (Test-Path -LiteralPath $winswTarget)) {
  Write-Host "Telechargement de WinSW $WinSWVersion..."
  $tmp = Join-Path ([IO.Path]::GetTempPath()) "CARLAB-WinSW-$WinSWVersion.exe"
  Invoke-WebRequest -UseBasicParsing -Uri $WinSWUrl -OutFile $tmp
  $hash = (Get-FileHash -LiteralPath $tmp -Algorithm SHA256).Hash
  if ($hash -ine $WinSWSha256) {
    Remove-Item -LiteralPath $tmp -Force
    throw "Empreinte SHA256 WinSW invalide ($hash). Installation interrompue."
  }
  Copy-Item -LiteralPath $tmp -Destination $winswTarget -Force
  Remove-Item -LiteralPath $tmp -Force
}

# 5. Configuration WinSW + copie des scripts utilitaires dans l'installation.
[IO.File]::WriteAllText(
  (Join-Path $InstallDir "$ServiceName.xml"),
  $xml,
  (New-Object System.Text.UTF8Encoding($false))
)
foreach ($tool in @('uninstall-service.ps1', 'carlab-service.ps1')) {
  $srcTool = Join-Path $SourceDir $tool
  if (Test-Path -LiteralPath $srcTool) {
    Copy-Item -LiteralPath $srcTool -Destination (Join-Path $InstallDir $tool) -Force
  }
}

# 6. Enregistrement + demarrage du service.
Push-Location -LiteralPath $InstallDir
try {
  & $winswTarget install
  if ($LASTEXITCODE -ne 0) {
    throw "Echec de l'enregistrement du service (WinSW code $LASTEXITCODE)."
  }
  if (-not $NoStart) {
    & $winswTarget start
    if ($LASTEXITCODE -ne 0) {
      throw "Echec du demarrage du service (WinSW code $LASTEXITCODE)."
    }
  }
} finally {
  Pop-Location
}

# 7. Verification de sante (API Hono).
if (-not $NoStart) {
  $ok = $false
  for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Seconds 1
    try {
      $resp = Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:$Port/api/health" -TimeoutSec 2
      if ($resp.StatusCode -eq 200) { $ok = $true; break }
    } catch {
      # Le service demarre encore.
    }
  }
  if (-not $ok) {
    Write-Host "Contenu de $LogDir :"
    Get-ChildItem -LiteralPath $LogDir -ErrorAction SilentlyContinue |
      Select-Object Name, Length |
      Format-Table -AutoSize |
      Out-String |
      Write-Host
    throw "Le service ne repond pas sur http://127.0.0.1:$Port/api/health. Consulte les logs dans $LogDir."
  }
  Write-Host "Service '$ServiceName' installe et demarre."
  Write-Host "Application : http://127.0.0.1:$Port (a installer comme PWA depuis Chrome/Edge)"
} else {
  Write-Host "Service '$ServiceName' installe (non demarre : -NoStart)."
}

Write-Host "Donnees : $DataDir"
Write-Host "Logs    : $LogDir"
Write-Host "Gestion : carlab-service.ps1 status|start|stop|restart|logs"
