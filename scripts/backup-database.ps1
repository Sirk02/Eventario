<#
.SYNOPSIS
    Backs up the Eventario database and prunes old backups.

.DESCRIPTION
    Nobody else is backing this up. The database lives on a single box in the
    restaurant, so if that disk fails without this running, every reservation is
    gone. Schedule it daily (see DEPLOYMENT.md).

    Writes a compressed native SQL Server backup, verifies it, then deletes backups
    older than the retention window. Verification matters: an unverified backup is a
    guess, and the moment you find out is the moment you needed it.

.EXAMPLE
    .\backup-database.ps1 -BackupPath "D:\Backups\Eventario"
#>
[CmdletBinding()]
param(
    [string]$ServerInstance = 'localhost',
    [string]$Database       = 'eventario',
    [string]$BackupPath     = 'C:\Backups\Eventario',
    [int]   $RetentionDays  = 30
)

$ErrorActionPreference = 'Stop'

if (-not (Test-Path $BackupPath)) {
    New-Item -ItemType Directory -Path $BackupPath -Force | Out-Null
    Write-Host "Created backup directory: $BackupPath"
}

$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$file  = Join-Path $BackupPath "$Database-$stamp.bak"

$backupSql = @"
BACKUP DATABASE [$Database]
TO DISK = N'$file'
WITH COMPRESSION, CHECKSUM, INIT, STATS = 10,
     NAME = N'$Database full backup $stamp';
"@

$verifySql = "RESTORE VERIFYONLY FROM DISK = N'$file' WITH CHECKSUM;"

try {
    Write-Host "Backing up [$Database] to $file ..."
    # -b makes sqlcmd exit non-zero on error, so a failed backup fails this script
    # instead of quietly logging and reporting success to Task Scheduler.
    sqlcmd -S $ServerInstance -E -b -Q $backupSql
    if ($LASTEXITCODE -ne 0) { throw "Backup failed with exit code $LASTEXITCODE" }

    Write-Host 'Verifying backup ...'
    sqlcmd -S $ServerInstance -E -b -Q $verifySql
    if ($LASTEXITCODE -ne 0) { throw "Verification failed with exit code $LASTEXITCODE" }

    Write-Host "Backup verified: $file"
}
catch {
    Write-Error "BACKUP FAILED: $_"
    exit 1
}

# Prune only after a verified success, so a run of failures never erodes the history.
$cutoff = (Get-Date).AddDays(-$RetentionDays)
$stale  = Get-ChildItem -Path $BackupPath -Filter "$Database-*.bak" |
          Where-Object { $_.LastWriteTime -lt $cutoff }

foreach ($old in $stale) {
    Remove-Item $old.FullName -Force
    Write-Host "Removed old backup: $($old.Name)"
}

Write-Host "Done. Retention: $RetentionDays days."
