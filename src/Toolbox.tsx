import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronRight,
  CircleAlert,
  ClipboardList,
  Copy,
  ExternalLink,
  Globe,
  Info,
  MailSearch,
  Network,
  Search,
  SquareTerminal,
  type LucideIcon,
} from 'lucide-react'
import {
  analyzeHeaders,
  checkMailDns,
  codeSources,
  commands,
  errors,
  findErrors,
  subnet,
  type DnsResult,
} from './diagnostics'
import './toolbox.css'

type Props = {
  tool: string | null
  onSelect: (id: string | null) => void
  notify: (message: string) => void
}
type Notify = Pick<Props, 'notify'>
type Tool = { id: string; title: string; description: string; icon: LucideIcon; color: string }

export const tools: Tool[] = [
  {
    id: 'dns',
    title: 'DNS-kontroll',
    description: 'Kontrollera domänens e-postposter för Microsoft 365.',
    icon: Globe,
    color: '#2865df',
  },
  {
    id: 'headers',
    title: 'E-postanalys',
    description: 'Granska SPF, DKIM, DMARC och meddelandets väg.',
    icon: MailSearch,
    color: '#0b9089',
  },
  {
    id: 'errors',
    title: 'Felkoder',
    description: 'Hitta orsaker och nästa steg för vanliga Microsoft-fel.',
    icon: CircleAlert,
    color: '#d17717',
  },
  {
    id: 'commands',
    title: 'Kommandon',
    description: 'Kopiera PowerShell-kommandon för lokal felsökning.',
    icon: SquareTerminal,
    color: '#7651d3',
  },
  {
    id: 'network',
    title: 'Nätkalkylator',
    description: 'Beräkna nätmask, adressintervall och broadcast.',
    icon: Network,
    color: '#097cac',
  },
  {
    id: 'notes',
    title: 'Ärendeanteckning',
    description: 'Sammanfatta felsökningen för ditt ärendesystem.',
    icon: ClipboardList,
    color: '#c5507a',
  },
]

function ToolIcon({ tool }: { tool: Tool }) {
  return (
    <span className="tb-icon" style={{ color: tool.color }}>
      <tool.icon size={22} aria-hidden />
    </span>
  )
}

export function Toolbox({ tool, onSelect, notify }: Props) {
  const active = tools.find((item) => item.id === tool)
  if (!active)
    return (
      <div className="tb">
        <div className="tb-grid">
          {tools.map((item) => (
            <button className="tb-card tb-tile" key={item.id} onClick={() => onSelect(item.id)}>
              <div className="tb-row">
                <ToolIcon tool={item} />
                <ChevronRight aria-hidden size={18} />
              </div>
              <strong>{item.title}</strong>
              <span>{item.description}</span>
            </button>
          ))}
        </div>
      </div>
    )
  return (
    <div className="tb" key={active.id}>
      <button className="tb-back" onClick={() => onSelect(null)}>
        <ArrowLeft size={16} /> Alla verktyg
      </button>
      <section className="tb-card tb-inner">
        <header className="tb-heading">
          <ToolIcon tool={active} />
          <div>
            <h2>{active.title}</h2>
            <p>{active.description}</p>
          </div>
        </header>
        {tool === 'dns' && <Dns notify={notify} />}
        {tool === 'network' && <NetworkCalc notify={notify} />}
        {tool === 'headers' && <Headers notify={notify} />}
        {tool === 'notes' && <Notes notify={notify} />}
        {(tool === 'errors' || tool === 'commands') && (
          <Reference notify={notify} isCommands={tool === 'commands'} />
        )}
      </section>
    </div>
  )
}

function CopyButton({
  value,
  label = 'Kopiera',
  primary,
  notify,
}: Notify & { value: string; label?: string; primary?: boolean }) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      notify('Kopierat till urklipp')
    } catch {
      notify('Webbläsaren blockerade kopiering. Markera texten och kopiera manuellt.')
    }
  }
  return (
    <button type="button" className={primary ? 'tb-btn tb-main' : 'tb-btn'} disabled={!value} onClick={copy}>
      <Copy size={15} />
      {label}
    </button>
  )
}

function Source({ path }: { path: string }) {
  return (
    <a
      className="tb-source"
      href={'https://learn.microsoft.com/sv-se/' + path}
      target="_blank"
      rel="noopener noreferrer"
    >
      Microsoft Learn <ExternalLink size={13} aria-hidden />
    </a>
  )
}

function Dns({ notify }: Notify) {
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const [results, setResults] = useState<DnsResult[]>([])
  const [loading, setLoading] = useState(false)
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  async function lookup(event: FormEvent) {
    event.preventDefault()
    if (loading) return
    setError('')
    setResults([])
    setLoading(true)
    const request = new AbortController()
    controller.current = request
    const timeout = window.setTimeout(() => request.abort(), 9000)
    try {
      const data = await checkMailDns(input, request.signal)
      if (!data) {
        setError('Ange en publik domän utan sökväg, protokoll eller e-postadress.')
        return
      }
      setResults(data)
    } catch {
      setError('Domänlistan kunde inte laddas. Kontrollera nätanslutningen och ladda om sidan.')
    } finally {
      window.clearTimeout(timeout)
      setLoading(false)
    }
  }
  const summary = results
    .map((row) => row.label + ' · ' + row.name + '\n' + (row.error || row.values.join('\n') || 'Ingen träff'))
    .join('\n\n')
  return (
    <>
      <form onSubmit={lookup}>
        <label htmlFor="tb-domain">Publik domän</label>
        <p className="tb-hint" id="tb-provider">
          När du väljer Kontrollera skickas domänen och dess e-postuppslag till Google Public DNS. Ange endast
          offentliga domännamn.
        </p>
        <div className="tb-flex">
          <input
            id="tb-domain"
            value={input}
            disabled={loading}
            placeholder="företag.se"
            maxLength={253}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-describedby="tb-provider"
            aria-invalid={!!error}
            onChange={(event) => {
              setInput(event.target.value)
              setError('')
              setResults([])
            }}
          />
          <button type="submit" className="tb-btn tb-main" disabled={loading || !input.trim()}>
            <Search size={16} />
            {loading ? 'Kontrollerar…' : 'Kontrollera'}
          </button>
        </div>
        {error && (
          <p className="tb-error" role="alert">
            {error}
          </p>
        )}
      </form>
      {results.length > 0 && (
        <div className="tb-section" aria-live="polite">
          <div className="tb-row">
            <h3>DNS-svar</h3>
            <CopyButton value={summary} label="Kopiera svar" notify={notify} />
          </div>
          <div className="tb-list">
            {results.map(({ label, values, name, error }) => (
              <div key={label} className="tb-item">
                <div className="tb-row">
                  <strong>{label}</strong>
                  <span className={error ? 'tb-error' : values.length ? 'tb-tag tb-good' : 'tb-tag'}>
                    {error || (values.length ? 'Hittad' : 'Ingen träff')}
                  </span>
                </div>
                <small>{name}</small>
                {values.map((text, index) => (
                  <code key={index}>{text}</code>
                ))}
              </div>
            ))}
          </div>
          <p className="tb-hint">
            En träff visar att posten finns. Jämför värdet med domänens inställningar i Microsoft 365.
            DKIM-kontrollen gäller Microsofts två CNAME-poster.
          </p>
          <Source path="microsoft-365/enterprise/external-domain-name-system-records" />
        </div>
      )}
    </>
  )
}

function NetworkCalc({ notify }: Notify) {
  const [input, setInput] = useState('192.168.1.42/24')
  const result = subnet(input)
  const fields = result && [
    ['Nätadress', result.network + '/' + result.prefix],
    ['Nätmask', result.netmask],
    ['Första värdadress', result.first],
    ['Sista värdadress', result.last],
    ['Broadcast', result.broadcast ?? 'Saknas'],
    ['Antal värdadresser', result.hosts.toLocaleString('sv-SE')],
  ]
  return (
    <>
      <label htmlFor="tb-network">IPv4-adress med prefix (CIDR)</label>
      <input
        id="tb-network"
        value={input}
        autoComplete="off"
        placeholder="192.168.1.42/24"
        spellCheck={false}
        maxLength={24}
        aria-invalid={!result}
        onChange={(event) => setInput(event.target.value)}
      />
      {fields ? (
        <div className="tb-section">
          <dl className="tb-stats">
            {fields.map(([key, value]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <div className="tb-row">
            <p>
              {result.prefix === 31
                ? 'Beräknat för en punkt-till-punkt-länk.'
                : result.prefix === 32
                  ? 'Prefixet /32 avser en enda adress.'
                  : 'Antalet tar hänsyn till nätadress och broadcast.'}
            </p>
            <CopyButton
              notify={notify}
              value={fields.map((pair) => pair.join(' · ')).join('\n')}
              label="Kopiera resultat"
            />
          </div>
        </div>
      ) : (
        <p className="tb-error" role="status">
          Ange fyra tal mellan 0 och 255 följt av /0 till /32.
        </p>
      )}
    </>
  )
}

const exampleHeaders = [
  'Received: from relay.example.org by mail.example.net; Mon, 23 Nov 2026 10:11:03 +0000',
  'Received: from client.example.org by relay.example.org; Mon, 23 Nov 2026 10:10:54 +0000',
  'Authentication-Results: mail.example.net; spf=pass smtp.mailfrom=example.org;',
  ' dkim=none; dmarc=pass header.from=example.org; compauth=pass',
  'From: support@example.org',
  'Message-ID: <test-123@example.org>',
].join('\n')

function Headers({ notify }: Notify) {
  const [input, setInput] = useState('')
  const [result, setResult] = useState<ReturnType<typeof analyzeHeaders>>()
  function update(value: string) {
    setInput(value)
    setResult(undefined)
  }
  return (
    <>
      <div className="tb-row">
        <label htmlFor="tb-mail">Meddelandehuvuden</label>
        <button className="tb-back" onClick={() => update(input ? '' : exampleHeaders)}>
          {input ? 'Rensa' : 'Fyll i exempel'}
        </button>
      </div>
      <textarea
        id="tb-mail"
        className="tb-mono"
        autoComplete="off"
        placeholder="Received: …&#10;Authentication-Results: …"
        rows={7}
        spellCheck={false}
        maxLength={131072}
        value={input}
        onChange={(event) => update(event.target.value)}
      />
      <div className="tb-row">
        <p>Analysen sker i webbläsaren. Klistra bara in rubrikfälten från Outlook.</p>
        <button
          className="tb-btn tb-main"
          disabled={!input.trim()}
          onClick={() => setResult(analyzeHeaders(input))}
        >
          <Search size={16} /> Analysera
        </button>
      </div>
      {result === null && (
        <p className="tb-error" role="alert">
          Inga kända rubrikfält hittades. Kopiera de fullständiga meddelandehuvudena från Outlook.
        </p>
      )}
      {result && (
        <div className="tb-section" aria-live="polite">
          <div className="tb-row">
            <h3>Rapporterade kontroller</h3>
            {result.auth && (
              <CopyButton
                notify={notify}
                label="Kopiera kontroller"
                value={result.checks
                  .map(({ name, values }) => name + ' · ' + (values.join(', ') || 'Saknas'))
                  .join('\n')}
              />
            )}
          </div>
          <dl className="tb-stats tb-auth">
            {result.checks.map(({ name, values }) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>
                  {values.length
                    ? values.map((value, i) => (
                        <span
                          className={
                            'tb-tag ' +
                            (value === 'pass' ? 'tb-good' : value.includes('fail') ? 'tb-warn' : '')
                          }
                          key={i}
                        >
                          {value}
                        </span>
                      ))
                    : '–'}
                </dd>
              </div>
            ))}
          </dl>
          <p className="tb-hint">
            {result.authCount > 1
              ? 'Första fältet av ' + result.authCount + ' med Authentication-Results visas. '
              : !result.auth
                ? 'Authentication-Results saknas. '
                : ''}
            Rubrikfält kan förfalskas. Kontrollera vilken server som lagt till uppgifterna innan du drar
            slutsatser.
          </p>
          {result.auth && (
            <details>
              <summary>Authentication-Results</summary>
              <code>{result.auth}</code>
            </details>
          )}
          {result.details.length > 0 && (
            <dl className="tb-list">
              {result.details.map(([key, value]) => (
                <div key={key} className="tb-item">
                  <dt>{key}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          )}
          {result.hops.length > 0 && (
            <details>
              <summary>Transportväg ({result.hops.length} steg)</summary>
              <ol>
                {result.hops.map(({ server, time }, index) => (
                  <li key={index}>
                    {server} <small>{time}</small>
                  </li>
                ))}
              </ol>
            </details>
          )}
          <Source path="defender-office-365/email-authentication-troubleshoot" />
        </div>
      )}
    </>
  )
}

function Reference({ isCommands, notify }: Notify & { isCommands: boolean }) {
  const [query, setQuery] = useState('')
  const [area, setArea] = useState('')
  const terms = query.toLowerCase().trim().split(/\s+/)
  const entries: Array<(typeof errors)[number] | (typeof commands)[number]> = isCommands
    ? commands.filter((entry) => {
        const text = [entry.code, entry.title, entry.hint, 'PowerShell'].join(' ').toLowerCase()
        return terms.every((term) => text.includes(term))
      })
    : findErrors(query, area)
  return (
    <>
      <label className="tb-search">
        <Search size={17} aria-hidden />
        <input
          type="search"
          value={query}
          autoComplete="off"
          spellCheck={false}
          maxLength={1024}
          aria-label={isCommands ? 'Sök kommando' : 'Sök felkod'}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={
            isCommands
              ? 'Sök kommando, t.ex. Office eller DNS'
              : 'Sök kod eller symptom, t.ex. 53003 eller MFA'
          }
        />
      </label>
      <p className="tb-hint" role="status">
        {isCommands
          ? 'Kör kommandot i Windows PowerShell på den berörda datorn. Granska resultatet innan du delar det.'
          : 'Sök bland ' +
            errors.length +
            ' vanliga fel i Entra ID, Intune, Exchange Online och Windows Update.'}
      </p>
      {!isCommands && (
        <div className="tb-filters">
          {['', ...Object.keys(codeSources)].map((name) => (
            <button key={name} className="tb-btn" aria-pressed={name === area} onClick={() => setArea(name)}>
              {name || 'Alla'}
            </button>
          ))}
        </div>
      )}
      <div className="tb-list">
        {entries.map((entry) => {
          const error = 'area' in entry
          const path = entry.link || (error && codeSources[entry.area])
          return (
            <div className="tb-item tb-ref" key={entry.code}>
              {error && (
                <div className="tb-label">
                  <span className="tb-tag">{entry.code}</span> {entry.area}
                </div>
              )}
              <h3>{entry.title}</h3>
              <p>{entry.hint}</p>
              {!error && <code>{entry.code}</code>}
              <div className="tb-row">
                {path && <Source path={path} />}
                <CopyButton
                  notify={notify}
                  label={error ? 'Kopiera förklaring' : 'Kopiera kommando'}
                  value={
                    error
                      ? entry.area + ' · ' + entry.code + ' · ' + entry.title + '\n' + entry.hint
                      : entry.code
                  }
                />
              </div>
            </div>
          )
        })}
      </div>
      {!entries.length && (
        <div className="tb-section">
          <p>Inga träffar. Prova ett kortare sökord eller bara koden.</p>
          {!isCommands && (
            <a
              className="tb-source"
              href="https://learn.microsoft.com/sv-se/"
              target="_blank"
              rel="noopener noreferrer"
            >
              Öppna Microsoft Learn <ArrowUpRight size={14} />
            </a>
          )}
          <button
            className="tb-back"
            onClick={() => {
              setQuery('')
              setArea('')
            }}
          >
            Visa alla
          </button>
        </div>
      )}
    </>
  )
}

const noteFields = [
  ['Problem', 'Vad fungerar inte och sedan när?'],
  ['Påverkan', 'Vilka tjänster eller arbetsuppgifter berörs?'],
  ['Felsökning', 'Vad har du kontrollerat eller testat?'],
  ['Resultat', 'Vad visade testerna?'],
  ['Nästa steg', 'Vem följer upp och när?'],
]

function Notes({ notify }: Notify) {
  const [fields, setFields] = useState<Record<string, string>>({})
  const [clearing, setClearing] = useState(false)
  const summary = noteFields
    .filter(([name]) => fields[name]?.trim())
    .map(([name]) => name + '\n' + fields[name].trim())
    .join('\n\n')
  return (
    <>
      <p className="tb-info">
        <Info size={16} />
        Skriv utan lösenord eller känsliga uppgifter. Kopiera texten innan du lämnar verktyget, eftersom
        utkastet försvinner då.
      </p>
      <div className="tb-notes">
        <div>
          {noteFields.map(([name, hint]) => (
            <label key={name}>
              {name}
              <textarea
                value={fields[name] ?? ''}
                rows={2}
                placeholder={hint}
                maxLength={4000}
                autoComplete="off"
                spellCheck={false}
                onChange={(event) => {
                  setFields({ ...fields, [name]: event.target.value })
                  setClearing(false)
                }}
              />
            </label>
          ))}
        </div>
        <div>
          <h3>Förhandsvisning</h3>
          <div className="tb-preview">
            {summary || <p>Fyllda fält visas här i samma ordning som i anteckningen.</p>}
          </div>
          <div className="tb-row">
            <CopyButton primary notify={notify} value={summary} label="Kopiera anteckning" />
            {summary && (
              <button
                className="tb-back"
                onClick={() => {
                  if (clearing) setFields({})
                  setClearing(!clearing)
                }}
              >
                {clearing ? 'Bekräfta rensning' : 'Rensa'}
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
