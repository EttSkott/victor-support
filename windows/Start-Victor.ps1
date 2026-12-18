#requires -Version 5.1
[CmdletBinding()]
param([switch]$ShowLink)

$ErrorActionPreference = 'Stop'
# Ignore default credentials and server overrides that may be defined by an operator's profile.
$PSDefaultParameterValues = @{}
if ($PSVersionTable.PSEdition -ne 'Desktop' -or -not [Environment]::Is64BitProcess) {
    throw 'Öppna Windows PowerShell 5.1 (64 bitar) och kör skriptet där.'
}
. (Join-Path $PSScriptRoot 'Directory.ps1')
. (Join-Path $PSScriptRoot 'Server.ps1')

function Open-VictorPage {
    param([string]$Address)
    try { Start-Process -FilePath $Address }
    catch { Write-Warning 'Kunde inte öppna webbläsaren. Starta om med -ShowLink för att visa den lokala länken.' }
}

try {
    $assets = Get-VictorAssets (Join-Path $PSScriptRoot '..\dist')
} catch {
    throw 'Kunde inte läsa webbfilerna. Packa upp hela paketet med mapparna windows och dist bredvid varandra.'
}
$module = Join-Path $PSHOME 'Modules\ActiveDirectory\ActiveDirectory.psd1'
if (-not (Test-Path -LiteralPath $module -PathType Leaf)) {
    throw 'RSAT för Active Directory saknas. Läs windows\README.md innan du fortsätter.'
}
Import-Module -Name $module -ErrorAction Stop
try {
    $domain = Get-ADDomain -Current LoggedOnUser -ErrorAction Stop
    if (-not $domain.DNSRoot -or -not $domain.DistinguishedName) { throw 'Domänen saknas.' }
} catch {
    throw 'Kontots AD-domän kunde inte nås. Kontrollera Windows-kontot och anslutningen till domännätet eller VPN.'
}

$state = @{
    Assets = $assets
    Domain = $domain
    Operator = [Security.Principal.WindowsIdentity]::GetCurrent().Name
    Secret = New-VictorSecret
}
$listeners = @()
$clients = @{}
try {
    $listeners = @(Open-VictorListeners)
    $address = 'http://localhost:47321/#victor=' + $state.Secret
    Write-Host "Victor läser $($domain.DNSRoot) med kontot $($state.Operator)."
    Write-Host 'Tryck O för att öppna igen. Avsluta med Ctrl+C när du är klar.'
    if ($ShowLink) {
        Write-Host 'Länken ger lokal åtkomst under sessionen. Dela den inte.'
        Write-Host $address
    } else {
        Open-VictorPage $address
    }
    $keyboard = $Host.Name -eq 'ConsoleHost' -and -not [Console]::IsInputRedirected
    while ($true) {
        Invoke-VictorPoll $state $listeners $clients
        if ($keyboard -and [Console]::KeyAvailable -and [Console]::ReadKey($true).Key -eq [ConsoleKey]::O) {
            Open-VictorPage $address
        }
        Start-Sleep -Milliseconds 20
    }
} finally {
    foreach ($listener in $listeners) { $listener.Stop() }
    foreach ($client in @($clients.Keys)) { $client.Close() }
    $state.Secret = $null
    $address = $null
}
