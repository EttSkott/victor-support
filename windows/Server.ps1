# A loopback-only server for the packaged web client. No URL ACL or administrator role required.
function New-VictorSecret {
    $bytes = [byte[]]::new(32)
    $generator = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $generator.GetBytes($bytes) } finally { $generator.Dispose() }
    return [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
}

function Test-VictorSecret {
    param([string]$Header, [string]$Secret)
    if ($Header -cnotmatch '^Bearer [a-f0-9]{64}$' -or $Secret.Length -ne 64) { return $false }
    $diff = 0
    for ($i = 0; $i -lt 64; $i++) {
        $diff = $diff -bor ([int]$Secret[$i] -bxor [int]$Header[$i + 7])
    }
    return $diff -eq 0
}

function Get-VictorAssets {
    param([string]$Dist)
    $files = @{}
    $mime = @{
        '.html' = 'text/html; charset=utf-8'
        '.svg' = 'image/svg+xml'
        '.js' = 'text/javascript; charset=utf-8'
        '.css' = 'text/css; charset=utf-8'
        '.woff2' = 'font/woff2'
    }
    # Build an in-memory allowlist once. No request path is ever passed to the filesystem.
    foreach ($subdirectory in @('', 'assets')) {
        $folder = Get-Item -LiteralPath (Join-Path $Dist $subdirectory) -ErrorAction Stop
        if ($folder.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Länkade webbmappar stöds inte.' }
        foreach ($file in (Get-ChildItem -LiteralPath $folder.FullName -File)) {
            if ($file.Attributes -band [IO.FileAttributes]::ReparsePoint) { continue }
            if ($subdirectory) {
                if ($file.Name -cnotmatch '^[A-Za-z0-9_-]+\.(js|css|woff2)$') { continue }
                $path = '/assets/' + $file.Name
            } else {
                if ($file.Name -cnotin @('index.html', 'redirect.html', 'victor.svg', 'workspace.svg')) { continue }
                $path = '/' + $file.Name
            }
            $files[$path] = @{
                Code = 200
                Mime = $mime[$file.Extension]
                Body = [IO.File]::ReadAllBytes($file.FullName)
                Truncated = $false
            }
        }
    }
    if (-not $files['/index.html'] -or -not $files['/redirect.html'] -or
        -not ($files.Keys -match '^/assets/main-.+\.js$') -or -not ($files.Keys -match '^/assets/main-.+\.css$')) {
        throw 'Webbfiler saknas i dist.'
    }
    $files['/'] = $files['/index.html']
    return $files
}

function New-VictorJson {
    param([int]$Code, [object]$Value, [bool]$Truncated = $false)
    if ($Code -ne 200) { $Value = @{ error = [string]$Value } }
    $json = ConvertTo-Json -InputObject $Value -Depth 6 -Compress
    return @{
        Code = $Code
        Mime = 'application/json; charset=utf-8'
        Body = [Text.Encoding]::UTF8.GetBytes($json)
        Truncated = $Truncated
    }
}

function Get-VictorResponse {
    param([hashtable]$State, [string]$Request)
    $lines = $Request -split '\r\n'
    if ($lines[0] -cnotmatch '^GET (/[\x21-\x7e]*) HTTP/1\.1$') {
        return New-VictorJson 400 'Endast GET med HTTP/1.1 stöds.'
    }
    $target = $Matches[1]
    $headers = @{}
    foreach ($line in ($lines | Select-Object -Skip 1)) {
        if ($line -cnotmatch '^([A-Za-z0-9-]+):[ \t]*([\x20-\x7e]*)$' -or $headers.ContainsKey($Matches[1])) {
            return New-VictorJson 400 'Ogiltiga HTTP-huvuden.'
        }
        $headers[$Matches[1]] = $Matches[2].Trim()
    }
    if ($headers['Host'] -cne 'localhost:47321' -or $headers.ContainsKey('Transfer-Encoding') -or
        ($headers.ContainsKey('Content-Length') -and $headers['Content-Length'] -ne '0')) {
        return New-VictorJson 400 'Ogiltig lokal begäran.'
    }
    if (-not $target.StartsWith('/api/', [StringComparison]::Ordinal)) {
        $path = ($target -split '\?', 2)[0]
        if ($State.Assets.ContainsKey($path)) { return $State.Assets[$path] }
        return New-VictorJson 404 'Filen hittades inte.'
    }
    if ($headers['Sec-Fetch-Site'] -cne 'same-origin' -or $headers['X-Victor-Client'] -cne '1' -or
        ($headers.ContainsKey('Origin') -and $headers['Origin'] -cne 'http://localhost:47321')) {
        return New-VictorJson 403 'Öppna Victor lokalt i en modern webbläsare.'
    }
    if (-not (Test-VictorSecret $headers['Authorization'] $State.Secret)) {
        return New-VictorJson 401 'Öppna länken igen från Victors PowerShell-fönster.'
    }
    if ($target -ceq '/api/session') {
        return New-VictorJson 200 @{ domain = $State.Domain.DNSRoot; name = $State.Operator }
    }
    if ($target -cmatch '^/api/(users|groups|devices)\?q=([^&#]*)$') {
        $kind = $Matches[1]
        $query = [Uri]::UnescapeDataString($Matches[2].Replace('+', ' ')).Trim()
        if ($query.Length -lt 2 -or $query.Length -gt 80 -or $query -match '[\p{Cc}\p{Cf}]') {
            return New-VictorJson 400 'Skriv mellan 2 och 80 tecken utan kontrolltecken.'
        }
    } elseif ($target -cmatch '^/api/groups/([0-9A-Fa-f]{8}-(?:[0-9A-Fa-f]{4}-){3}[0-9A-Fa-f]{12})/members$') {
        $kind = 'members'
        $query = $Matches[1]
    } else {
        return New-VictorJson 404 'Ogiltig lokal sökning.'
    }
    try {
        $rows = @(Find-VictorEntry $State.Domain $kind $query)
        return New-VictorJson 200 @($rows | Select-Object -First 50) ($rows.Count -gt 50)
    } catch {
        # Never include AD exception strings, transport details or raw request text.
        return New-VictorJson 503 'Kunde inte läsa Active Directory. Kontrollera nätverk, VPN och behörigheter.'
    }
}

function Send-VictorResponse {
    param([IO.Stream]$Stream, [hashtable]$Response)
    $status = @{ 200 = 'OK'; 400 = 'Bad Request'; 401 = 'Unauthorized'; 403 = 'Forbidden'; 404 = 'Not Found'; 503 = 'Service Unavailable' }
    $headers = @(
        "HTTP/1.1 $($Response.Code) $($status[$Response.Code])"
        "Content-Type: $($Response.Mime)"
        "Content-Length: $($Response.Body.Length)"
        "X-Victor-Truncated: $([int]$Response.Truncated)"
        'Cache-Control: no-store'
        'Referrer-Policy: no-referrer'
        'X-Content-Type-Options: nosniff'
        'X-Frame-Options: SAMEORIGIN'
        "Content-Security-Policy: frame-ancestors 'self'"
        'Cross-Origin-Resource-Policy: same-origin'
        'Connection: close'
        ''
        ''
    ) -join [Environment]::NewLine
    $bytes = [Text.Encoding]::ASCII.GetBytes($headers)
    $Stream.Write($bytes, 0, $bytes.Length)
    $Stream.Write($Response.Body, 0, $Response.Body.Length)
}

function Open-VictorListeners {
    $addresses = @([Net.IPAddress]::Loopback)
    if ([Net.Sockets.Socket]::OSSupportsIPv6) { $addresses += [Net.IPAddress]::IPv6Loopback }
    $listeners = @()
    try {
        foreach ($address in $addresses) {
            $listener = [Net.Sockets.TcpListener]::new($address, 47321)
            $listeners += $listener
            $listener.ExclusiveAddressUse = $true
            $listener.Start(16)
        }
        return $listeners
    } catch {
        foreach ($listener in $listeners) { $listener.Stop() }
        throw 'Kunde inte reservera localhost:47321. Kontrollera om Victor redan körs.'
    }
}

function Invoke-VictorPoll {
    param([hashtable]$State, $Listeners, [hashtable]$Clients)
    # Process ready connections only, since browsers may preconnect several idle sockets.
    foreach ($listener in $Listeners) {
        while ($Clients.Count -lt 16 -and $listener.Pending()) {
            $client = $listener.AcceptTcpClient()
            if (-not [Net.IPAddress]::IsLoopback($client.Client.RemoteEndPoint.Address)) {
                $client.Close()
                continue
            }
            $client.SendTimeout = 3000
            $client.ReceiveTimeout = 3000
            $Clients[$client] = @{ Stream = $client.GetStream(); Data = ''; Deadline = [datetime]::UtcNow.AddSeconds(5) }
        }
    }
    $end = [Environment]::NewLine + [Environment]::NewLine
    foreach ($client in @($Clients.Keys)) {
        $peer = $Clients[$client]
        try {
            if ([datetime]::UtcNow -lt $peer.Deadline) {
                if (-not $peer.Stream.DataAvailable) { continue }
                $buffer = [byte[]]::new(4096)
                $count = $peer.Stream.Read($buffer, 0, $buffer.Length)
                $peer.Data += [Text.Encoding]::ASCII.GetString($buffer, 0, $count)
                if ($count -gt 0 -and $peer.Data.Length -le 16384) {
                    $stop = $peer.Data.IndexOf($end, [StringComparison]::Ordinal)
                    if ($stop -lt 0) { continue }
                    $response = Get-VictorResponse $State $peer.Data.Substring(0, $stop)
                    Send-VictorResponse $peer.Stream $response
                }
            }
        } catch {
            # A disconnected browser or an unreadable request terminates only this socket.
        }
        $client.Close()
        $Clients.Remove($client)
    }
}
