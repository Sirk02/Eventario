<#
.SYNOPSIS
    Backs up every database on the MariaDB server, plus users and grants.

.DESCRIPTION
    Replaces the Eventario-only backup script. This server holds the casino's
    table-games accounting, the turnos app, and Eventario, all in one MariaDB
    instance -- backing up only one of them was never the right shape.

    What it captures, and why:

      * Every user database, each to its own file. Per-database files mean a single
        corrupt table cannot cost you the others, and a selective restore does not
        require extracting one database out of a 30 MB combined dump.

      * Users and grants, as replayable SQL. On 2026-08-27 the Aria privilege tables
        were corrupted and `aria_chk` discarded every row in mysql.db while
        "repairing" it. The grants had to be reconstructed by guesswork from
        application configs. A grants file makes that a one-command restore.

      * The mysql system database itself, as a raw fallback.

    Each dump is verified before anything is pruned, so a run of failures can never
    erode the history. Exits non-zero on any failure so Task Scheduler shows a red
    "Last Run Result" instead of silently reporting success.

.PARAMETER OffsitePath
    Optional second destination -- a network share or removable drive. A backup on
    the same disk as the database protects against nothing that actually happens.

.EXAMPLE
    .\backup-databases.ps1 -DbPassword "secreto"

.EXAMPLE
    .\backup-databases.ps1 -DbPassword "secreto" -OffsitePath "\\NAS\respaldos\mariadb"
#>
[CmdletBinding()]
param(
    [string]$DbUser        = 'root',
    [Parameter(Mandatory)][string]$DbPassword,
    [string]$MysqlBinPath  = 'C:\xampp1\mysql\bin',
    [string]$BackupPath    = 'C:\Backups\MariaDB',
    [string]$OffsitePath   = '',
    [int]   $RetentionDays = 30,
    [string[]]$ExcludeDatabases = @('information_schema', 'performance_schema', 'sys')
)

$ErrorActionPreference = 'Stop'
$stamp    = Get-Date -Format 'yyyyMMdd-HHmmss'
$runDir   = Join-Path $BackupPath $stamp
$logFile  = Join-Path $BackupPath "backup-$stamp.log"
$failures = @()

function Write-Log {
    param([string]$Message, [string]$Level = 'INFO')
    $line = "{0} [{1}] {2}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Level, $Message
    Write-Host $line
    Add-Content -Path $logFile -Value $line -ErrorAction SilentlyContinue
}

$mysql     = Join-Path $MysqlBinPath 'mysql.exe'
$mysqldump = Join-Path $MysqlBinPath 'mysqldump.exe'

foreach ($exe in @($mysql, $mysqldump)) {
    if (-not (Test-Path $exe)) { throw "Not found: $exe. Check -MysqlBinPath." }
}

New-Item -ItemType Directory -Path $runDir -Force | Out-Null
Write-Log "Backup started. Target: $runDir"

# Credentials go in a temp defaults file rather than on the command line, where any
# user running `tasklist` or reading the scheduled task definition could see them.
$cnf = Join-Path $env:TEMP "mariadb-backup-$stamp.cnf"
@"
[client]
user=$DbUser
password=$DbPassword
"@ | Set-Content -Path $cnf -Encoding ASCII

try {
    # ---------------------------------------------------------------------------
    # 1. Enumerate databases at run time.
    #
    # Deliberately not a hardcoded list: someone adds a database next year, nobody
    # remembers to update this script, and it is missing from the backups until the
    # day it matters.
    # ---------------------------------------------------------------------------
    $allDatabases = & $mysql "--defaults-extra-file=$cnf" -N -B -e "SHOW DATABASES;" 2>&1
    if ($LASTEXITCODE -ne 0) { throw "Could not list databases: $allDatabases" }

    $databases = $allDatabases | Where-Object { $_ -and ($ExcludeDatabases -notcontains $_) }
    Write-Log ("Databases to back up ({0}): {1}" -f $databases.Count, ($databases -join ', '))

    # ---------------------------------------------------------------------------
    # 2. Users and grants, as replayable SQL.
    # ---------------------------------------------------------------------------
    $grantsFile = Join-Path $runDir '00-users-and-grants.sql'
    Write-Log 'Exporting users and grants ...'

    $header = @(
        "-- Users and grants, captured $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')",
        "-- Restore with: mysql -u root -p < 00-users-and-grants.sql",
        "-- Passwords are included as hashes, so accounts restore without being reset.",
        ''
    )
    Set-Content -Path $grantsFile -Value $header -Encoding UTF8

    $accounts = & $mysql "--defaults-extra-file=$cnf" -N -B `
        -e "SELECT CONCAT(QUOTE(user), '@', QUOTE(host)) FROM mysql.user;" 2>&1

    if ($LASTEXITCODE -ne 0) {
        $failures += 'grants (could not enumerate accounts)'
        Write-Log "Could not enumerate accounts: $accounts" 'ERROR'
    }
    else {
        foreach ($account in ($accounts | Where-Object { $_ })) {
            $grants = & $mysql "--defaults-extra-file=$cnf" -N -B -e "SHOW GRANTS FOR $account;" 2>&1
            if ($LASTEXITCODE -eq 0) {
                Add-Content -Path $grantsFile -Value "-- $account"
                foreach ($g in $grants) { Add-Content -Path $grantsFile -Value "$g;" }
                Add-Content -Path $grantsFile -Value ''
            }
            else {
                Write-Log "Could not read grants for $account" 'WARN'
            }
        }
        Add-Content -Path $grantsFile -Value 'FLUSH PRIVILEGES;'
        Write-Log "Grants written to $grantsFile"
    }

    # ---------------------------------------------------------------------------
    # 3. One dump per database, each verified immediately.
    # ---------------------------------------------------------------------------
    foreach ($db in $databases) {
        $file = Join-Path $runDir "$db.sql"
        Write-Log "Dumping $db ..."

        # --single-transaction takes a consistent snapshot of InnoDB tables without
        # locking them, so a 4am backup cannot block a late transaction on the floor.
        # It does not protect Aria/MyISAM tables, which is why `mysql` is dumped too.
        & $mysqldump "--defaults-extra-file=$cnf" `
            --single-transaction `
            --routines --triggers --events `
            --default-character-set=utf8mb4 `
            --result-file="$file" `
            --databases $db 2>&1 | Out-Null

        if ($LASTEXITCODE -ne 0) {
            $failures += $db
            Write-Log "FAILED: mysqldump exited $LASTEXITCODE for $db" 'ERROR'
            continue
        }

        # A dump missing this marker was truncated -- disk full, killed process.
        if (-not (Test-Path $file)) {
            $failures += $db
            Write-Log "FAILED: no output file for $db" 'ERROR'
            continue
        }

        $sizeMb = [math]::Round((Get-Item $file).Length / 1MB, 2)
        $tail   = Get-Content $file -Tail 3 | Out-String

        if ($tail -notmatch 'Dump completed') {
            $failures += $db
            Write-Log "FAILED: $db dump is truncated (no completion marker)" 'ERROR'
            continue
        }

        Write-Log "  OK  $db  ($sizeMb MB)"
    }

    # ---------------------------------------------------------------------------
    # 4. Compress the run into a single archive.
    # ---------------------------------------------------------------------------
    $archive = Join-Path $BackupPath "mariadb-$stamp.zip"
    Write-Log "Compressing to $archive ..."
    Compress-Archive -Path (Join-Path $runDir '*') -DestinationPath $archive -Force
    Remove-Item $runDir -Recurse -Force

    $archiveMb = [math]::Round((Get-Item $archive).Length / 1MB, 2)
    Write-Log "Archive created: $archive ($archiveMb MB)"

    # ---------------------------------------------------------------------------
    # 5. Off-site copy.
    # ---------------------------------------------------------------------------
    if ($OffsitePath) {
        try {
            if (-not (Test-Path $OffsitePath)) {
                New-Item -ItemType Directory -Path $OffsitePath -Force | Out-Null
            }
            Copy-Item $archive -Destination $OffsitePath -Force
            Write-Log "Copied off-site to $OffsitePath"
        }
        catch {
            $failures += 'offsite-copy'
            Write-Log "Off-site copy FAILED: $_" 'ERROR'
        }
    }
    else {
        Write-Log 'No -OffsitePath given. This backup exists only on the server disk.' 'WARN'
    }
}
finally {
    Remove-Item $cnf -Force -ErrorAction SilentlyContinue
}

# -------------------------------------------------------------------------------
# 6. Prune only after a clean run, so repeated failures never erode the history.
# -------------------------------------------------------------------------------
if ($failures.Count -eq 0) {
    $cutoff = (Get-Date).AddDays(-$RetentionDays)
    Get-ChildItem -Path $BackupPath -Filter 'mariadb-*.zip' |
        Where-Object { $_.LastWriteTime -lt $cutoff } |
        ForEach-Object {
            Remove-Item $_.FullName -Force
            Write-Log "Pruned old backup: $($_.Name)"
        }
    Get-ChildItem -Path $BackupPath -Filter 'backup-*.log' |
        Where-Object { $_.LastWriteTime -lt $cutoff } |
        ForEach-Object { Remove-Item $_.FullName -Force }

    Write-Log "Backup completed successfully. Retention: $RetentionDays days."
    exit 0
}
else {
    Write-Log ("Backup completed WITH FAILURES: {0}" -f ($failures -join ', ')) 'ERROR'
    Write-Log 'Old backups were NOT pruned, because this run cannot be trusted.' 'ERROR'
    exit 1
}
