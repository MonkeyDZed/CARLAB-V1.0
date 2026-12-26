#Requires -Version 5.1
<#
  Outil de gestion courante du service Windows CARLAB Atelier.
  Exemples :
    .\carlab-service.ps1 status
    .\carlab-service.ps1 restart       (PowerShell administrateur)
    .\carlab-service.ps1 logs
#>
[CmdletBinding()]
param(
  [ValidateSet('status', 'start', 'stop', 'restart', 'logs')]
  [string]$Action = 'status',
  [string]$InstallDir = (Join-Path $env:ProgramFiles 'CARLAB-Atelier'),
  [string]$DataDir = (Join-Path $env:ProgramData 'CARLAB-Atelier'),
  [int]$Lines = 40
)

$ErrorActionPreference = 'Stop'
$ServiceName = 'CARLAB-Atelier'
$LogDir = Join-Path $DataDir 'logs'

function Get-ServicePort {
  $xmlPath = Join-Path $InstallDir "$ServiceName.xml"
  if (Test-Path -LiteralPath $xmlPath) {
    $raw = Get-Content -LiteralPath $xmlPath -Raw -Encoding UTF8
    $match = [regex]::Match($raw, '<env\s+name="PORT"\s+value="(\d+)"')
    if ($match.Success) { return $match.Groups[1].Value }
  }
  return '3001'
}

switch ($Action) {
  'status' {
    $svc = Get-Service -Name $ServiceName -ErrorAction SilentlyContinue
    if (-not $svc) {
      Write-Host "Service '$ServiceName' non installe."
      exit 1
    }
    Write-Host "Service : $($svc.Status) (demarrage : $($svc.StartType))"
    $port = Get-ServicePort
    try {
      $resp = Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:$port/api/health" -TimeoutSec 3
      Write-Host "API     : OK $($resp.Content)"
      Write-Host "URL     : http://127.0.0.1:$port"
    } catch {
      Write-Host "API     : injoignable sur http://127.0.0.1:$port"
      exit 1
    }
  }
  'start' {
    Start-Service -Name $ServiceName
    Write-Host "Service '$ServiceName' demarre."
  }
  'stop' {
    Stop-Service -Name $ServiceName
    Write-Host "Service '$ServiceName' arrete."
  }
  'restart' {
    Restart-Service -Name $ServiceName
    Write-Host "Service '$ServiceName' redemarre."
  }
  'logs' {
    if (-not (Test-Path -LiteralPath $LogDir)) {
      Write-Host "Dossier de logs introuvable : $LogDir"
      exit 1
    }
    Get-ChildItem -LiteralPath $LogDir -Filter *.log |
      Sort-Object LastWriteTime -Descending |
      Select-Object -First 6 |
      ForEach-Object {
        Write-Host "--- $($_.Name) ($($_.LastWriteTime)) ---"
        Get-Content -LiteralPath $_.FullName -Tail $Lines
      }
  }
}
