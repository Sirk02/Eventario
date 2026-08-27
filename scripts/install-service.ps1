<#
.SYNOPSIS
    Installs Eventario as a Windows Service using NSSM.

.DESCRIPTION
    NSSM is used rather than an npm package because it is a single self-contained
    executable with no build step and no Node dependency of its own -- it keeps
    working across Node upgrades, and it handles restart-on-failure and log rotation
    without extra code.

    Download NSSM from https://nssm.cc/download and put nssm.exe on PATH, or pass
    -NssmPath explicitly.

.EXAMPLE
    .\install-service.ps1 -AppRoot "C:\Apps\Eventario"
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)] [string]$AppRoot,
    [string]$ServiceName = 'Eventario',
    [string]$NssmPath    = 'nssm.exe',
    [string]$NodePath    = (Get-Command node -ErrorAction SilentlyContinue).Source
)

$ErrorActionPreference = 'Stop'

if (-not $NodePath) { throw 'Node.js not found on PATH. Install Node 20+ or pass -NodePath.' }

$entry   = Join-Path $AppRoot 'dist\server\main.js'
$logDir  = Join-Path $AppRoot 'logs'

if (-not (Test-Path $entry))                     { throw "Missing $entry. Run 'npm run build' first." }
if (-not (Test-Path (Join-Path $AppRoot '.env'))) { throw "Missing .env in $AppRoot. Copy .env.example and fill it in." }
if (-not (Test-Path $logDir)) { New-Item -ItemType Directory -Path $logDir -Force | Out-Null }

Write-Host "Installing service '$ServiceName' ..."
& $NssmPath install $ServiceName $NodePath $entry
& $NssmPath set $ServiceName AppDirectory $AppRoot
& $NssmPath set $ServiceName DisplayName  "D'Lena Eventario"
& $NssmPath set $ServiceName Description  "Sistema de gestion de eventos de D'Lena"

# Start with Windows, and come back up on its own if it ever dies.
& $NssmPath set $ServiceName Start        SERVICE_AUTO_START
& $NssmPath set $ServiceName AppExit Default Restart
& $NssmPath set $ServiceName AppRestartDelay 5000

# Structured stdout/stderr to rotating files, so a crash at 9pm is still readable
# the next morning instead of having scrolled off a console nobody was watching.
& $NssmPath set $ServiceName AppStdout (Join-Path $logDir 'eventario.log')
& $NssmPath set $ServiceName AppStderr (Join-Path $logDir 'eventario-error.log')
& $NssmPath set $ServiceName AppRotateFiles 1
& $NssmPath set $ServiceName AppRotateOnline 1
& $NssmPath set $ServiceName AppRotateBytes 10485760

# SIGTERM-equivalent first, so in-flight bookings finish before the process dies.
& $NssmPath set $ServiceName AppStopMethodConsole 15000

Write-Host "Starting service ..."
& $NssmPath start $ServiceName

Write-Host ""
Write-Host "Service '$ServiceName' installed and started."
Write-Host "Check status with:  $NssmPath status $ServiceName"
Write-Host "Logs:               $logDir"
