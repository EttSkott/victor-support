# Functions only. The launcher loads RSAT, tests supply their own synthetic cmdlets.
function ConvertTo-VictorFilterValue {
    param([string]$Value)
    # Escape only the literal attribute value. The caller adds the single prefix wildcard.
    return $Value.Replace('\', '\5c').Replace('*', '\2a').Replace('(', '\28').Replace(')', '\29').Replace('/', '\2f').Replace([string][char]0, '\00')
}

function ConvertTo-VictorDate {
    param($Date)
    if ($null -eq $Date) { return '' }
    return ([datetime]$Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffZ', [cultureinfo]::InvariantCulture)
}

function Get-VictorUsers {
    param([hashtable]$Scope, [string]$Filter)
    $properties = 'DisplayName', 'mail', 'Department', 'Title', 'OfficePhone', 'LockedOut', 'PasswordLastSet', 'LastLogonDate'
    foreach ($item in (Get-ADUser @Scope -LDAPFilter $Filter -Properties $properties)) {
        $name = $item.DisplayName
        if (-not $name) { $name = $item.Name }
        $user = @{
            id = [string]$item.ObjectGUID
            source = 'ad'
            distinguishedName = [string]$item.DistinguishedName
            name = [string]$name
            email = [string]$item.mail
            upn = [string]$item.UserPrincipalName
            department = [string]$item.Department
            jobTitle = [string]$item.Title
            phone = [string]$item.OfficePhone
            enabled = $item.Enabled
            passwordSet = ConvertTo-VictorDate $item.PasswordLastSet
            lastLogon = ConvertTo-VictorDate $item.LastLogonDate
            licenseIds = @()
        }
        if ($null -ne $item.LockedOut) { $user.locked = [bool]$item.LockedOut }
        $user
    }
}

function Find-VictorEntry {
    param($Domain, [string]$Kind, [string]$Query)
    $scope = @{
        Server = $Domain.DNSRoot
        SearchBase = $Domain.DistinguishedName
        SearchScope = 'Subtree'
        ResultSetSize = 51
        ErrorAction = 'Stop'
    }
    if ($Kind -eq 'members') {
        $group = Get-ADGroup -Identity ([guid]$Query) -Server $Domain.DNSRoot -ErrorAction Stop
        if (-not $group.DistinguishedName) { throw 'Gruppen saknas.' }
        # A bounded, direct membership query. Never download the entire member attribute.
        $dn = ConvertTo-VictorFilterValue $group.DistinguishedName
        Get-VictorUsers $scope "(memberOf=$dn)"
        return
    }

    $prefix = ConvertTo-VictorFilterValue $Query
    switch ($Kind) {
        'users' {
            Get-VictorUsers $scope "(|(displayName=$prefix*)(name=$prefix*)(sAMAccountName=$prefix*)(userPrincipalName=$prefix*)(mail=$prefix*))"
        }
        'groups' {
            $filter = "(|(name=$prefix*)(sAMAccountName=$prefix*)(mail=$prefix*))"
            foreach ($item in (Get-ADGroup @scope -LDAPFilter $filter -Properties mail,Description)) {
                $type = if ([string]$item.GroupCategory -eq 'Security') { 'Säkerhet' } else { 'Distribution' }
                @{
                    id = [string]$item.ObjectGUID
                    source = 'ad'
                    distinguishedName = [string]$item.DistinguishedName
                    name = [string]$item.Name
                    email = [string]$item.mail
                    description = [string]$item.Description
                    type = $type
                }
            }
        }
        'devices' {
            $filter = "(|(name=$prefix*)(dNSHostName=$prefix*))"
            foreach ($item in (Get-ADComputer @scope -LDAPFilter $filter -Properties OperatingSystem,OperatingSystemVersion,LastLogonDate)) {
                @{
                    id = [string]$item.ObjectGUID
                    source = 'ad'
                    distinguishedName = [string]$item.DistinguishedName
                    name = [string]$item.Name
                    os = [string]$item.OperatingSystem
                    version = [string]$item.OperatingSystemVersion
                    enabled = $item.Enabled
                    lastLogon = ConvertTo-VictorDate $item.LastLogonDate
                    user = ''
                    compliance = ''
                    lastSync = ''
                    serial = ''
                    model = ''
                }
            }
        }
        default { throw 'Okänd objekttyp.' }
    }
}
