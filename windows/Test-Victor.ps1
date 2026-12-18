#requires -Version 5.1
# No RSAT import, browser, directory access or Windows sign-in. All AD commands are local fixtures.
$ErrorActionPreference = 'Stop'
$PSModuleAutoLoadingPreference = 'None'
Import-Module Microsoft.PowerShell.Utility
Import-Module Microsoft.PowerShell.Management
. (Join-Path $PSScriptRoot 'Directory.ps1')
. (Join-Path $PSScriptRoot 'Server.ps1')
$script:checks = 0
function Assert-Victor {
    param([bool]$Condition, [string]$Label)
    if (-not $Condition) { throw "Misslyckat test: $Label" }
    $script:checks++
}

$script:calls = 0
$script:rowCount = 1
$script:simulateFailure = $false
$script:guid = '2a5378ae-8294-4280-a350-737105e7a5a2'
$script:base = 'DC=prov,DC=example'
$script:domain = @{ DNSRoot = 'prov.example'; DistinguishedName = $script:base }
function Assert-VictorScope {
    param($Parameters)
    $script:calls++
    Assert-Victor ($Parameters.Server -eq $script:domain.DNSRoot -and $Parameters.ResultSetSize -eq 51 -and
        $Parameters.SearchBase -eq $script:base -and $Parameters.SearchScope -eq 'Subtree') 'Domängräns och storleksgräns'
    $script:filter = $Parameters.LDAPFilter
}
function Get-ADUser {
    [CmdletBinding()]
    param($Server, $SearchBase, $SearchScope, $ResultSetSize, $LDAPFilter, $Properties)
    Assert-VictorScope $PSBoundParameters
    if ($script:simulateFailure) { throw 'Mock error with private details' }
    for ($i = 1; $i -le $script:rowCount; $i++) {
        [pscustomobject]@{
            ObjectGUID = $script:guid
            Name = "Åsa $i"
            mail = "asa$i@prov.example"
            UserPrincipalName = "asa$i@prov.example"
            Enabled = $true
            LockedOut = $false
            PasswordLastSet = [datetime]::new(2026, 1, 1, 13, 30, 0, [DateTimeKind]::Utc)
        }
    }
}
function Get-ADGroup {
    [CmdletBinding()]
    param($Server, $SearchBase, $SearchScope, $ResultSetSize, $LDAPFilter, $Properties, $Identity)
    if ($Identity) {
        Assert-Victor ($Identity -is [guid] -and $Identity -eq $script:guid -and $Server -eq $script:domain.DNSRoot) 'Grupp-ID'
    } else {
        Assert-VictorScope $PSBoundParameters
    }
    [pscustomobject]@{ ObjectGUID = $script:guid; Name = 'IT'; GroupCategory = 'Security'; DistinguishedName = "CN=IT (A),$script:base" }
}
function Get-ADComputer {
    [CmdletBinding()]
    param($Server, $SearchBase, $SearchScope, $ResultSetSize, $LDAPFilter, $Properties)
    Assert-VictorScope $PSBoundParameters
    [pscustomobject]@{ ObjectGUID = $script:guid; Name = 'PC-01'; OperatingSystem = 'Windows'; Enabled = $false }
}

$state = @{
    Domain = $script:domain
    Operator = 'PROV\labb'
    Secret = New-VictorSecret
    Assets = @{ '/' = @{ Code = 200; Body = [byte[]]@(1); Mime = 'text/html'; Truncated = $false } }
}
$dist = Join-Path $PSScriptRoot '..\dist'
if (Test-Path -LiteralPath $dist) {
    $state.Assets = Get-VictorAssets $dist
    Assert-Victor ($state.Assets.ContainsKey('/redirect.html') -and $state.Assets.ContainsKey('/')) 'Startsida och omdirigering'
    Assert-Victor (@($state.Assets.Keys -match '^/assets/.+\.js$').Count -gt 0) 'JavaScript'
}
Assert-Victor ($state.Secret -cmatch '^[0-9a-f]{64}$' -and $state.Secret -cne (New-VictorSecret)) 'Unik nyckel'
$nl = [Environment]::NewLine
$headers = @('Host: localhost:47321', 'Sec-Fetch-Site: same-origin', 'X-Victor-Client: 1', "Authorization: Bearer $($state.Secret)") -join $nl
function Invoke-VictorFixture {
    param([string]$Path, [string]$Fields = $headers)
    Get-VictorResponse $state "GET $Path HTTP/1.1$nl$Fields"
}
function Read-VictorFixture {
    param($Response)
    [Text.Encoding]::UTF8.GetString($Response.Body)
}
foreach ($path in @('/../Directory.ps1', '/assets/../index.html', '/assets/main.js.map', '/%2e%2e/', '/api/groups/bad/members', '/api/users?q=a&b=x')) {
    Assert-Victor ((Invoke-VictorFixture $path).Code -eq 404) "Nekad väg $path"
}
foreach ($q in @('', 'a', 'a+', 'a%00b', ('x' * 81))) {
    Assert-Victor ((Invoke-VictorFixture "/api/users?q=$q").Code -eq 400) 'Ogiltig sökning'
}
foreach ($forbidden in @(
    $headers.Replace('localhost', 'exempel.invalid')
    $headers.Replace('same-origin', 'cross-site')
    $headers.Replace('X-Victor-Client', 'X-Fake')
    $headers.Replace('Authorization', 'X-Fake')
    $headers.Replace($state.Secret, (New-VictorSecret))
    "$headers$nl origin: http://localhost:81"
    "$headers$($nl)Origin: https://example.invalid"
    "$headers$($nl)hOST: localhost:47321"
    "$headers$($nl)Content-Length: 42"
    "$headers$($nl)Transfer-Encoding: chunked"
)) {
    Assert-Victor ((Invoke-VictorFixture '/api/users?q=test' $forbidden).Code -in 400,401,403) 'Nekad begäran'
}
Assert-Victor ($script:calls -eq 0) 'Ingen katalogkontakt för avvisade anrop'
$session = Read-VictorFixture (Invoke-VictorFixture '/api/session') | ConvertFrom-Json
Assert-Victor ($session.domain -eq 'prov.example' -and $session.name -eq 'PROV\labb') 'Session'
$users = Read-VictorFixture (Invoke-VictorFixture '/api/users?q=%C3%85s%2A%28%29%5C%2F')
Assert-Victor ($script:filter.Contains('(displayName=Ås\2a\28\29\5c\2f*)')) 'Svenska tecken och bokstavlig sökning'
Assert-Victor ($users.StartsWith('[') -and $users.EndsWith(']')) 'Lista med en användare'
$user = $users | ConvertFrom-Json
Assert-Victor ($user.name -eq 'Åsa 1' -and $user.enabled -and $user.locked -eq $false -and $user.licenseIds.Count -eq 0 -and
    $user.passwordSet -eq '2026-01-01T13:30:00.000Z' -and $user.source -eq 'ad') 'Användaruppgifter'
$device = Read-VictorFixture (Invoke-VictorFixture '/api/devices?q=PC') | ConvertFrom-Json
Assert-Victor ($device.name -eq 'PC-01' -and $device.enabled -eq $false -and $device.lastSync -eq '' -and $device.compliance -eq '') 'Dator'
$group = Read-VictorFixture (Invoke-VictorFixture '/api/groups?q=IT') | ConvertFrom-Json
Assert-Victor ($group.type -eq 'Säkerhet' -and $group.id -eq $script:guid) 'Grupp'
$script:rowCount = 51
$members = Invoke-VictorFixture "/api/groups/$script:guid/members"
Assert-Victor ($script:filter -eq "(memberOf=CN=IT \28A\29,$script:base)") 'Direkta medlemmar'
Assert-Victor ($members.Truncated -and (Read-VictorFixture $members | ConvertFrom-Json).Count -eq 50) 'Högst 50 medlemmar'
$script:rowCount = 0
Assert-Victor ((Read-VictorFixture (Invoke-VictorFixture '/api/users?q=AA')) -eq '[]') 'Tom lista'
$script:simulateFailure = $true
$failure = Invoke-VictorFixture '/api/users?q=AB'
Assert-Victor ($failure.Code -eq 503 -and (Read-VictorFixture $failure) -notmatch 'private details') 'Generiskt fel'

# Exercise real HTTP framing using only mock session data. No browser or AD connection.
$listeners = @()
$clients = @{}
try {
    $listeners = @(Open-VictorListeners)
    foreach ($listener in $listeners) {
        $endpoint = $listener.LocalEndpoint
        Assert-Victor ([Net.IPAddress]::IsLoopback($endpoint.Address)) 'Endast loopback'
        $browser = [Net.Sockets.TcpClient]::new($endpoint.AddressFamily)
        try {
            $browser.Connect($endpoint.Address, $endpoint.Port)
            $browser.ReceiveTimeout = 1500
            $stream = $browser.GetStream()
            $bytes = [Text.Encoding]::ASCII.GetBytes("GET /api/session HTTP/1.1$nl$headers$nl$nl")
            $stream.Write($bytes, 0, $bytes.Length)
            for ($n = 0; $n -lt 25 -and -not $stream.DataAvailable; $n++) {
                Invoke-VictorPoll $state $listeners $clients
                Start-Sleep -Milliseconds 10
            }
            $result = [IO.StreamReader]::new($stream).ReadToEnd()
            Assert-Victor ($result.StartsWith('HTTP/1.1 200 OK') -and $result.Contains('prov.example') -and
                $result.Contains('Cache-Control: no-store') -and $result -notmatch 'Access-Control-Allow-Origin') 'Lokalt HTTP-svar'
        } finally { $browser.Close() }
    }
} finally {
    foreach ($listener in $listeners) { $listener.Stop() }
    foreach ($client in @($clients.Keys)) { $client.Close() }
}
Write-Host "$script:checks kontroller godkända med fiktiva katalogdata."
