// DNS queries are limited to the public mail configuration for a user-entered domain.
const records = [
  { label: 'MX', prefix: '', type: 15 },
  { label: 'SPF', prefix: '', type: 16 },
  { label: 'DMARC', prefix: '_dmarc.', type: 16 },
  { label: 'Autodiscover', prefix: 'autodiscover.', type: 5 },
  { label: 'DKIM 1', prefix: 'selector1._domainkey.', type: 5 },
  { label: 'DKIM 2', prefix: 'selector2._domainkey.', type: 5 },
]

export async function publicDomain(input: string): Promise<string | null> {
  const raw = input.trim().replace(/\.$/, '')
  if (!/^[\p{L}\p{M}0-9.-]+$/u.test(raw)) return null
  let name: string
  try {
    name = new URL('https://' + raw).hostname
  } catch {
    return null
  }
  if (records.some((row) => name.length + row.prefix.length > 253) || name.endsWith('.arpa')) return null
  if (!name.split('.').every((part) => /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(part))) return null
  const { parse } = await import('tldts')
  const { isIcann, domain } = parse(name)
  return isIcann && domain ? name : null
}

export type DnsResult = { label: string; name: string; values: string[]; error?: string }
type GoogleResponse = { Status: number; TC?: boolean; Answer?: { type: number; data: string }[] }

export async function checkMailDns(input: string, signal: AbortSignal): Promise<DnsResult[] | null> {
  const domain = await publicDomain(input)
  if (!domain) return null
  return Promise.all(
    records.map(async ({ label, prefix, type }): Promise<DnsResult> => {
      const name = prefix + domain
      const query = new URLSearchParams({ name, type: String(type), edns_client_subnet: '0.0.0.0/0' })
      try {
        const response = await fetch('https://dns.google/resolve?' + query, {
          signal,
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          redirect: 'error',
          cache: 'no-store',
        })
        if (!response.ok) throw new Error()
        const { Status, TC, Answer }: GoogleResponse = await response.json()
        if (TC || (Status !== 0 && Status !== 3)) throw new Error()
        const values = (Answer ?? [])
          .filter((row) => row.type === type)
          .map((row) => row.data.replace(/"\s*"/g, '').replace(/^"|"$/g, ''))
          .filter((text) => {
            if (label === 'SPF') return /^v=spf1(?:\s|$)/i.test(text)
            if (label === 'DMARC') return /^v=DMARC1(?:\s*;|$)/i.test(text)
            return !!text
          })
        return { label, name, values }
      } catch {
        return { label, name, values: [], error: signal.aborted ? 'Tidsgräns nådd' : 'Uppslag misslyckades' }
      }
    }),
  )
}

function ipv4(address: number) {
  return [24, 16, 8, 0].map((shift) => (address >>> shift) & 255).join('.')
}

export function subnet(input: string) {
  const parts = input.trim().split('/')
  const octets = parts[0].split('.')
  if (parts.length !== 2 || !/^(?:0|[1-9]\d?)$/.test(parts[1]) || Number(parts[1]) > 32) return null
  if (octets.length !== 4 || octets.some((n) => !/^(?:0|[1-9]\d{0,2})$/.test(n) || Number(n) > 255))
    return null
  const address = octets.reduce((value, n) => 256 * value + Number(n), 0)
  const prefix = Number(parts[1])
  const total = 2 ** (32 - prefix)
  const start = address - (address % total)
  const last = start + total - 1
  // RFC 3021 point-to-point links use both IPv4 addresses. /32 denotes one host.
  const reserved = prefix < 31 ? 1 : 0
  return {
    prefix,
    network: ipv4(start),
    netmask: ipv4(2 ** 32 - total),
    first: ipv4(start + reserved),
    last: ipv4(last - reserved),
    broadcast: reserved ? ipv4(last) : null,
    hosts: total - 2 * reserved,
  }
}

export function analyzeHeaders(input: string) {
  // Unfold continuation lines only after isolating headers. Ignore the message body.
  const header = input
    .trimStart()
    .split(/\r?\n\r?\n/, 1)[0]
    .replace(/\r?\n[ \t]+/g, ' ')
  const fields = new Map<string, string[]>()
  for (const line of header.split(/\r?\n/)) {
    const pair = /^([\w-]+):\s*(.+)$/.exec(line)
    if (!pair) continue
    const key = pair[1].toLowerCase()
    if (!fields.has(key)) fields.set(key, [])
    fields.get(key)!.push(pair[2].trim())
  }
  const authentication = fields.get('authentication-results') ?? []
  const received = fields.get('received') ?? []
  const details = ['From', 'Reply-To', 'Return-Path', 'Date', 'Message-ID']
    .map((key) => [key, fields.get(key.toLowerCase())?.join(' • ') || ''])
    .filter(([, value]) => value)
  if (!authentication.length && !received.length && !details.length) return null
  const auth = authentication[0] ?? ''
  const results = [...auth.matchAll(/(?:^|;)\s*(spf|dkim|dmarc|compauth)\s*=\s*([a-z]+)\b/gi)]
  const checks = ['SPF', 'DKIM', 'DMARC', 'CompAuth'].map((name) => ({
    name,
    values: results
      .filter((match) => match[1].toLowerCase() === name.toLowerCase())
      .map((match) => match[2].toLowerCase()),
  }))
  const hops = received.reverse().map((raw) => {
    const server = /\bby\s+([^\s;]+)/i.exec(raw)?.[1] ?? 'Okänd server'
    const time = raw.includes(';') ? raw.slice(raw.lastIndexOf(';') + 1).trim() : ''
    return { server, time }
  })
  return { details, checks, hops, auth, authCount: authentication.length }
}

export const commands = [
  {
    title: 'Entra ID och enkel inloggning',
    hint: 'Kör som den berörda användaren. Kontrollera AzureAdJoined, DomainJoined och AzureAdPrt.',
    code: 'dsregcmd /status',
    link: 'entra/identity/devices/troubleshoot-device-dsregcmd',
  },
  {
    title: 'Installerad version av Microsoft 365',
    hint: 'Visar produkt och version för Office med Click-to-Run i 64-bitars PowerShell.',
    code: "Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Office\\ClickToRun\\Inventory\\Office\\16.0' | Select-Object OfficeProductReleaseIds, OfficePackageVersion",
    link: 'microsoft-365-apps/updates/microsoft-guidance-on-office-build-install',
  },
  {
    title: 'Grupprinciper för användaren',
    hint: 'Se vilka GPO:er som gäller i den aktuella Windows-sessionen.',
    code: 'gpresult /scope user /r',
  },
  {
    title: 'IP-adress och DNS',
    hint: 'Visar nätverkskort, adresser, gateway och DNS-servrar på den här datorn.',
    code: 'Get-NetIPConfiguration',
  },
  {
    title: 'Windows-version och senaste start',
    hint: 'Kontrollera operativsystem, versionsnummer och när datorn startade senast.',
    code: 'Get-CimInstance Win32_OperatingSystem | Select-Object Caption, Version, BuildNumber, LastBootUpTime',
  },
  {
    title: 'Ledigt diskutrymme',
    hint: 'Se hur mycket utrymme som finns kvar på lokala diskar.',
    code: 'Get-Volume | Where-Object DriveLetter | Select-Object DriveLetter, SizeRemaining, Size',
  },
  {
    title: 'Fel i programloggen',
    hint: 'Hämta de tio senaste felen i Windows programlogg med tid, källa och händelse-ID.',
    code: "Get-WinEvent -FilterHashtable @{LogName='Application'; Level=2} -MaxEvents 10 | Select-Object TimeCreated, ProviderName, Id",
  },
  {
    title: 'Utskriftsköer',
    hint: 'Kontrollera skrivare, drivrutin och aktuell status.',
    code: 'Get-Printer | Select-Object Name, DriverName, PrinterStatus',
  },
]

export const codeSources = {
  'Entra ID': 'entra/identity-platform/reference-error-codes',
  'Exchange Online':
    'exchange/mail-flow-best-practices/non-delivery-reports-in-exchange-online/non-delivery-reports-in-exchange-online',
  'Windows Update': 'windows/deployment/update/windows-update-errors',
  Intune: 'troubleshoot/mem/intune/app-management/app-install-error-codes',
}

export const errors: {
  area: keyof typeof codeSources
  code: string
  title: string
  hint: string
  link?: string
}[] = [
  {
    area: 'Entra ID',
    code: 'AADSTS53003',
    title: 'Villkorsstyrd åtkomst blockerar inloggningen',
    hint: 'Öppna händelsen i Entras inloggningslogg. Kontrollera vilken princip som blockerade åtkomsten och vilka villkor som gällde.',
  },
  {
    area: 'Entra ID',
    code: 'AADSTS50053',
    title: 'Kontot är låst eller IP-adressen blockerad',
    hint: 'Kontrollera felorsaken i inloggningsloggen. Följ organisationens säkerhetsrutin om försöken ser misstänkta ut.',
  },
  {
    area: 'Entra ID',
    code: 'AADSTS50076',
    title: 'Inloggningen kräver MFA',
    hint: 'Be användaren logga in interaktivt och endast godkänna sin egen begäran om multifaktorautentisering.',
  },
  {
    area: 'Entra ID',
    code: 'AADSTS50079',
    title: 'Användaren behöver registrera MFA',
    hint: 'Kontrollera om säkerhetsinformationen behöver registreras eller om en extern identitetsleverantör saknar MFA-uppgift.',
  },
  {
    area: 'Entra ID',
    code: 'AADSTS50011',
    title: 'Omdirigeringsadressen är fel',
    hint: 'Jämför hela adressen, inklusive port och sökväg, med den som är registrerad i Entra för appen.',
  },
  {
    area: 'Entra ID',
    code: 'AADSTS50020',
    title: 'Kontot saknar åtkomst till organisationen',
    hint: 'Kontrollera vilket konto användaren valde och om en gästinbjudan behövs för den aktuella organisationen.',
  },
  {
    area: 'Entra ID',
    code: 'AADSTS50034',
    title: 'Användaren hittades inte',
    hint: 'Jämför inloggningsnamnet med användarens UPN och kontrollera att rätt organisation är vald.',
  },
  {
    area: 'Entra ID',
    code: 'AADSTS50055',
    title: 'Lösenordet har gått ut',
    hint: 'Hänvisa användaren till organisationens godkända flöde för lösenordsbyte.',
  },
  {
    area: 'Entra ID',
    code: 'AADSTS50057',
    title: 'Kontot är inaktiverat',
    hint: 'Kontrollera kontostatus och vem som ansvarar för behörigheten innan ärendet går vidare.',
  },
  {
    area: 'Entra ID',
    code: 'AADSTS50105',
    title: 'Användaren saknar apptilldelning',
    hint: 'Kontrollera användarens och gruppens tilldelningar under Företagsprogram i Entra.',
  },
  {
    area: 'Entra ID',
    code: 'AADSTS50126',
    title: 'Fel användarnamn eller lösenord',
    hint: 'Kontrollera UPN och om lösenordet nyligen ändrats. Vid hybridmiljö kan synkroniseringen behöva kontrolleras.',
  },
  {
    area: 'Entra ID',
    code: 'AADSTS53000',
    title: 'Enheten uppfyller inte kraven',
    hint: 'Kontrollera efterlevnad och tidpunkt för senaste synkronisering i Intune.',
  },
  {
    area: 'Entra ID',
    code: 'AADSTS65001',
    title: 'Appen saknar samtycke',
    hint: 'Låt appägaren granska vilka behörigheter som begärs och vem som kan godkänna dem.',
  },
  {
    area: 'Entra ID',
    code: 'AADSTS65004',
    title: 'Samtycket avböjdes',
    hint: 'Kontrollera att rätt app öppnades och att användaren vet vilka behörigheter appen begär.',
  },
  {
    area: 'Entra ID',
    code: 'AADSTS90094',
    title: 'Administratörens samtycke behövs',
    hint: 'Skicka appens namn och begärda behörigheter till den som granskar åtkomst i organisationen.',
  },
  {
    area: 'Entra ID',
    code: 'AADSTS9002326',
    title: 'Webbappen har fel plattform',
    hint: 'Kontrollera att returadressen är registrerad för en ensidesapp (SPA) i Entra.',
    link: 'entra/identity-platform/how-to-add-redirect-uri',
  },
  {
    area: 'Entra ID',
    code: 'AADSTS700016',
    title: 'Appen hittades inte i organisationen',
    hint: 'Kontrollera klient-ID, vald organisation och om företagsprogrammet finns i Entra.',
  },
  {
    area: 'Exchange Online',
    code: '550 5.1.10',
    title: 'Mottagaren hittades inte',
    hint: 'Jämför SMTP-adressen i leveransfelet med mottagarens adresser. Kontrollera även eventuell vidarebefordran.',
  },
  {
    area: 'Exchange Online',
    code: '5.7.1',
    title: 'E-postmeddelandet avvisades',
    hint: 'Läs hela serversvaret. Kontrollera avsändarbehörighet, mottagarrestriktioner och transportregler.',
  },
  {
    area: 'Exchange Online',
    code: '5.2.122',
    title: 'Mottagarens timgräns är nådd',
    hint: 'Kontrollera volymen inkommande meddelanden och om någon tjänst skickar ovanligt mycket e-post.',
  },
  {
    area: 'Intune',
    code: '0x87D1041C',
    title: 'Appen upptäcktes inte efter installation',
    hint: 'Jämför Intunes identifieringsregel med appens installerade version och kontrollera om appen finns kvar.',
  },
  {
    area: 'Windows Update',
    code: '0x80070005',
    title: 'Åtkomst nekad vid uppdatering',
    hint: 'Jämför tidpunkten i uppdateringshistoriken med CBS.log och kontrollera vilken fil eller registernyckel som berörs.',
  },
  {
    area: 'Windows Update',
    code: '0x800F081F',
    title: 'Källfiler saknas',
    hint: 'Leta efter saknade paket i CBS.log och kontrollera organisationens källa för Windows-komponenter.',
  },
  {
    area: 'Windows Update',
    code: '0x80070570',
    title: 'En fil är skadad eller oläsbar',
    hint: 'Identifiera berört paket i uppdateringsloggen och följ organisationens rutin för reparation av Windows.',
  },
]

export function findErrors(input: string, area = '') {
  const query = input.trim().toLowerCase()
  const code = /\b(?:aadsts\s*\d{5,}|0x[0-9a-f]{8}|5\.\d\.\d{1,3}|\d{5,})\b/i.exec(query)?.[0]
  const terms = query.split(/\s+/)
  return errors.filter((entry) => {
    if (area && area !== entry.area) return false
    if (code)
      return entry.code.toLowerCase().replace(/^(aadsts|550 |0x)/, '') === code.replace(/^(aadsts\s*|0x)/, '')
    const text = [entry.code, entry.title, entry.hint, entry.area].join(' ').toLowerCase()
    return terms.every((term) => text.includes(term))
  })
}
