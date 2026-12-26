#Requires -Version 5.1
<#
  Désinstalle le service Windows CARLAB Atelier.
  Les données (C:\ProgramData\CARLAB-Atelier par défaut) sont conservées
  sauf si -RemoveData est passé explicitement.
#>
[CmdletBinding()]
param(
  [string]$InstallDir = (Join-Path $env:ProgramFiles 'CARLAB-Atelier'),
  [string]$DataDir = (Join-Path $env:ProgramData 'CARLAB-Atelier'),
  [switch]$RemoveData,
  [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
$ServiceName = 'CARLAB-Atelier'

function Test-Admin {
  $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
  $principal = New-Object Security.Principal.WindowsPrincipal($identity)
  return $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

if ($DryRun) {
  Write-Host "[DryRun] Desinstallation simulee."
  Write-Host "  Installation : $InstallDir"
  Write-Host "  Donnees      : $DataDir ($(if ($RemoveData) { 'SERONT SUPPRIMEES' } else { 'conservees' }))"
  exit 0
}

if (-not (Test-Admin)) {
  throw "Droits administrateur requis. Ouvre PowerShell en tant qu'administrateur puis relance uninstall-service.ps1."
}

$exe = Join-Path $InstallDir "$ServiceName.exe"
$service = Get-Service -Name $ServiceName -ErrorAction SilentlyContinue
if ($service) {
  if ($service.Status -ne 'Stopped') {
    Write-Host "Arret du service..."
    if (Test-Path -LiteralPath $exe) {
      & $exe stop | Out-Null
    } else {
      & sc.exe stop $ServiceName | Out-Null
    }
    for ($i = 0; $i -lt 20; $i++) {
      Start-Sleep -Milliseconds 500
      $svc = Get-Service -Name $ServiceName -ErrorAction SilentlyContinue
      if (-not $svc -or $svc.Status -eq 'Stopped') { break }
    }
  }
  Write-Host "Suppression du service..."
  if (Test-Path -LiteralPath $exe) {
    & $exe uninstall | Out-Null
  }
  Start-Sleep -Seconds 1
  if (Get-Service -Name $ServiceName -ErrorAction SilentlyContinue) {
    & sc.exe delete $ServiceName | Out-Null
    Start-Sleep -Seconds 1
  }
} else {
  Write-Host "Service '$ServiceName' deja absent."
}

if (Test-Path -LiteralPath $InstallDir) {
  Remove-Item -LiteralPath $InstallDir -Recurse -Force
  Write-Host "Dossier d'installation supprime : $InstallDir"
}

if ($RemoveData) {
  if (Test-Path -LiteralPath $DataDir) {
    Remove-Item -LiteralPath $DataDir -Recurse -Force
    Write-Host "Donnees supprimees : $DataDir"
  } else {
    Write-Host "Aucune donnee a supprimer dans $DataDir."
  }
} else {
  Write-Host "Donnees conservees : $DataDir"
  Write-Host "Pour les supprimer aussi : relance avec -RemoveData."
}
