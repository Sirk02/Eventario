<#
.SYNOPSIS
    Backs up the Eventario MariaDB database and prunes old backups.

.DESCRIPTION
    Nobody else is backing this up. The database lives on a single box in the
    restaurant, so if that disk fails without this running, every reservation is
    gone. Schedule it daily (see DEPLOYMENT.md).

    Writes a compressed SQL dump, verifies it is readable and complete, then deletes
    backups older than the retention window. Verification matters: an unverified
    backup is a guess, and the moment you find out is the moment you needed it.

.EXAMPLE
    .\backup-database.ps1 -BackupPath "D:\Backups\Eventario"
#>
[CmdletBinding()]
param(
    [string]$Database      = 'eventario',
    [string]$DbUser        = 'root',
    [string]$DbPassword    = '',
    # This machine carries more than one XAMPP installation. Only the one whose
    # mysqld.exe is actually running serves port 3306; backing up from a dormant
    # copy's binaries against a live server usually works, but the path is worth
    # passing explicitly rather than trusting the default. Find the live one with:
    #   Get-CimInstance Win32_Process -Filter "name='mysqld.exe'" |
    #     Select-Object ExecutablePath
    [string]$MysqlBinPath  = 'C:\xampp\mysql\bin',
    [string]$BackupPath    = 'C:\Backups\Eventario',
    [int]   $RetentionDays = 30
)

$ErrorActionPreference = 'Stop'

$mysqldump = Join-Path $MysqlBinPath 'mysqldump.exe'
if (-not (Test-Path $mysqldump)) { throw "mysqldump.exe not found at $mysqldump" }

if (-not (Test-Path $BackupPath)) {
    New-Item -ItemType Directory -Path $BackupPath -Force | Out-Null
    Write-Host "Created backup directory: $BackupPath"
}

$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$file  = Join-Path $BackupPath "$Database-$stamp.sql"

# Credentials go in a temp defaults file rather than on the command line, where they
# would be visible to any user running `tasklist` or reading the scheduled task.
$cnf = Join-Path $env:TEMP "eventario-backup-$stamp.cnf"
@"
[client]
user=$DbUser
password=$DbPassword
"@ | Set-Content -Path $cnf -Encoding ASCII

try {
    Write-Host "Backing up [$Database] to $file ..."

    # --single-transaction gives a consistent snapshot without locking the tables,
    # so a backup at 4am cannot block a late booking still being written.
    & $mysqldump "--defaults-extra-file=$cnf" `
        --single-transaction `
        --routines --triggers --events `
        --default-character-set=utf8mb4 `
        --result-file="$file" `
        $Database

    if ($LASTEXITCODE -ne 0) { throw "mysqldump failed with exit code $LASTEXITCODE" }

    # A dump that ends without this marker was truncated -- disk full, killed process.
    Write-Host 'Verifying backup ...'
    if (-not (Test-Path $file)) { throw 'Dump file was not created.' }

    $size = (Get-Item $file).Length
    if ($size -lt 1KB) { throw "Dump is suspiciously small ($size bytes)." }

    $tail = Get-Content $file -Tail 5 | Out-String
    if ($tail -notmatch 'Dump completed') {
        throw 'Dump does not end with the completion marker; it is truncated.'
    }

    Write-Host "Backup verified: $file ($([math]::Round($size / 1MB, 2)) MB)"

    Compress-Archive -Path $file -DestinationPath "$file.zip" -Force
    Remove-Item $file -Force
    Write-Host "Compressed to $file.zip"
}
catch {
    Write-Error "BACKUP FAILED: $_"
    exit 1
}
finally {
    Remove-Item $cnf -Force -ErrorAction SilentlyContinue
}

# Prune only after a verified success, so a run of failures never erodes the history.
$cutoff = (Get-Date).AddDays(-$RetentionDays)
Get-ChildItem -Path $BackupPath -Filter "$Database-*.sql.zip" |
    Where-Object { $_.LastWriteTime -lt $cutoff } |
    ForEach-Object {
        Remove-Item $_.FullName -Force
        Write-Host "Removed old backup: $($_.Name)"
    }

Write-Host "Done. Retention: $RetentionDays days."
Write-Host "REMINDER: copy $BackupPath off this machine. A backup on the same disk"
Write-Host "as the database does not protect against that disk failing."
