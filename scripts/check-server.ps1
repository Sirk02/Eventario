<#
.SYNOPSIS
    Surveys the target Windows server before installing Eventario.

.DESCRIPTION
    Answers the questions that decide how Eventario must be configured on a box that
    is already running other things (XAMPP, SQL Server, or both):

      1. Is there a real SQL Server service here, or only SSMS the client tool?
      2. What database engines are actually running, and on which ports?
      3. Is port 4000 free?
      4. Is this machine reachable from the internet?

    Read-only. Changes nothing. Run it in PowerShell on the server and send the output.

.EXAMPLE
    powershell -NoProfile -ExecutionPolicy Bypass -File .\check-server.ps1
#>
[CmdletBinding()]
param(
    [int]$AppPort = 4000
)

$ErrorActionPreference = 'Continue'

function Section($title) {
    Write-Host ''
    Write-Host ('=' * 72) -ForegroundColor DarkGray
    Write-Host "  $title" -ForegroundColor Cyan
    Write-Host ('=' * 72) -ForegroundColor DarkGray
}

Section '1. SQL Server — is the ENGINE here, or only the SSMS client?'

$mssqlServices = Get-Service -ErrorAction SilentlyContinue |
    Where-Object { $_.Name -like 'MSSQL$*' -or $_.Name -eq 'MSSQLSERVER' }

if ($mssqlServices) {
    Write-Host 'SQL Server engine FOUND on this machine:' -ForegroundColor Green
    $mssqlServices | Format-Table Name, Status, StartType -AutoSize | Out-String | Write-Host

    # Instance names live here; this is what goes into DATABASE_URL.
    $instances = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Microsoft SQL Server' `
        -Name InstalledInstances -ErrorAction SilentlyContinue
    if ($instances) {
        Write-Host "Installed instances: $($instances.InstalledInstances -join ', ')"
    }
} else {
    Write-Host 'NO SQL Server engine on this machine.' -ForegroundColor Yellow
    Write-Host 'If SSMS is installed, it is a client pointing at some other server.'
}

$ssms = Get-ChildItem 'C:\Program Files (x86)\Microsoft SQL Server Management Studio*',
                      'C:\Program Files\Microsoft SQL Server Management Studio*' `
        -ErrorAction SilentlyContinue | Select-Object -First 1
Write-Host "SSMS (client tool) installed: $(if ($ssms) { "yes - $($ssms.Name)" } else { 'no' })"

Section '2. XAMPP / MySQL / MariaDB'

$xamppServices = Get-Service -ErrorAction SilentlyContinue |
    Where-Object { $_.Name -match 'mysql|maria|apache|Apache' }
if ($xamppServices) {
    $xamppServices | Format-Table Name, Status, StartType -AutoSize | Out-String | Write-Host
} else {
    Write-Host 'No MySQL/MariaDB/Apache registered as Windows services.'
    Write-Host '(XAMPP often runs from its control panel instead of as a service.)'
}

# Which installation is actually SERVING? A machine can carry several XAMPP copies
# (C:\xampp, C:\xampp1, ...) and only one can hold port 3306. Assuming the default
# path sends you off repairing or backing up a dormant copy.
$running = Get-CimInstance Win32_Process -Filter "name='mysqld.exe'" -ErrorAction SilentlyContinue
if ($running) {
    Write-Host 'RUNNING database process(es):' -ForegroundColor Green
    $running | Select-Object ProcessId, ExecutablePath | Format-Table -AutoSize | Out-String | Write-Host
    Write-Host 'That ExecutablePath is the live installation. Use its bin directory for'
    Write-Host 'DATABASE_URL, for backups, and for any repair work.'
} else {
    Write-Host 'No mysqld.exe process is running.' -ForegroundColor Yellow
}

# Engine and version decide whether CHECK constraints are available:
# MariaDB needs 10.2.1+, MySQL needs 8.0.16+.
$candidates = Get-ChildItem 'C:\xampp*\mysql\bin\mysql.exe' -ErrorAction SilentlyContinue
if ($candidates) {
    if (@($candidates).Count -gt 1) {
        Write-Host ''
        Write-Host "WARNING: $(@($candidates).Count) XAMPP installations found." -ForegroundColor Yellow
        Write-Host 'Only the one matching the running process above is live.'
    }
    foreach ($exe in $candidates) {
        Write-Host ''
        Write-Host "Client: $($exe.FullName)"
        & $exe.FullName --version 2>&1 | Write-Host
    }
} else {
    Write-Host 'No mysql.exe found under C:\xampp*\mysql\bin.'
}

Section '3. Ports in use'

$interesting = @(80, 443, 1433, 3306, 3307, $AppPort)
$listening = Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue |
    Where-Object { $_.LocalPort -in $interesting } |
    Select-Object LocalAddress, LocalPort,
        @{ n = 'Process'; e = { (Get-Process -Id $_.OwningProcess -ErrorAction SilentlyContinue).ProcessName } } |
    Sort-Object LocalPort, LocalAddress -Unique

if ($listening) {
    $listening | Format-Table -AutoSize | Out-String | Write-Host
} else {
    Write-Host 'Nothing listening on the ports of interest.'
}

$portTaken = Get-NetTCPConnection -State Listen -LocalPort $AppPort -ErrorAction SilentlyContinue
if ($portTaken) {
    Write-Host "PORT $AppPort IS ALREADY IN USE - Eventario needs a different PORT in .env." -ForegroundColor Red
} else {
    Write-Host "Port $AppPort is free." -ForegroundColor Green
}

Section '4. Internet exposure'

$adapters = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object { $_.IPAddress -notlike '127.*' }
Write-Host 'Local IPv4 addresses:'
$adapters | Select-Object IPAddress, InterfaceAlias | Format-Table -AutoSize | Out-String | Write-Host

# RFC1918 private ranges, plus RFC3927 link-local (169.254.x.x). Link-local is what
# Windows assigns when DHCP fails; it is emphatically NOT a public address, and
# omitting it here previously produced a false "public IP" warning.
$private = $adapters | Where-Object {
    $_.IPAddress -like '10.*' -or $_.IPAddress -like '192.168.*' -or
    $_.IPAddress -like '169.254.*' -or
    $_.IPAddress -match '^172\.(1[6-9]|2[0-9]|3[01])\.'
}
$routable = $adapters | Where-Object { $_ -notin $private }
if (-not $routable) {
    Write-Host 'All local addresses are private or link-local.' -ForegroundColor Green
    Write-Host 'The machine is NOT directly on the internet. It could still be reached'
    Write-Host 'through port forwarding on the router - check the router to be certain.'
} else {
    Write-Host 'Possibly routable address(es) bound to this machine:' -ForegroundColor Yellow
    $routable | Select-Object IPAddress, InterfaceAlias | Format-Table -AutoSize | Out-String | Write-Host
    Write-Host 'The WAN comparison below is the decisive check.'
}

Write-Host ''
Write-Host 'Public IP as seen from outside (compare with the list above):'
try {
    $wan = (Invoke-RestMethod -Uri 'https://api.ipify.org?format=json' -TimeoutSec 8).ip
    Write-Host "  $wan"
    if ($adapters.IPAddress -contains $wan) {
        Write-Host '  This matches a local adapter: the box is directly internet-facing.' -ForegroundColor Red
    } else {
        Write-Host '  Different from local addresses: the box is behind NAT.' -ForegroundColor Green
    }
} catch {
    Write-Host '  Could not determine (no outbound internet, or blocked).'
}

Section '5. Firewall profiles'

Get-NetFirewallProfile -ErrorAction SilentlyContinue |
    Select-Object Name, Enabled, DefaultInboundAction |
    Format-Table -AutoSize | Out-String | Write-Host

Section 'Summary'

Write-Host "SQL Server engine present : $(if ($mssqlServices) { 'YES' } else { 'NO' })"
Write-Host "Port $AppPort available      : $(if ($portTaken) { 'NO' } else { 'YES' })"
Write-Host "Node.js installed         : $(if (Get-Command node -ErrorAction SilentlyContinue) { (node --version) } else { 'NOT INSTALLED' })"
Write-Host ''
Write-Host 'Send this whole output back and I will tell you what needs to change.'
