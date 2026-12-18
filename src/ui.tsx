import {
  AlertCircle,
  ArrowUpRight,
  ChevronRight,
  Copy,
  Monitor,
  Search,
  Server,
  UsersRound,
  X,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { description, initials, pages, stateOf, type Item } from './catalog'
import { useDesk, type Entry, type useDirectory } from './desk'
import { ConsentRequired } from './microsoft'

export function Mark({ name = 'Microsoft 365', size = 26 }: { name?: string; size?: number }) {
  let icon: ReactNode
  const n = name.toLowerCase()
  if (n.includes('exchange') || n.includes('outlook'))
    icon = (
      <>
        <rect x="7" y="6" width="23" height="22" rx="4" fill="#087ac5" />
        <path d="M7 10Q7 6 11 6H26Q30 6 30 10L18 19Z" fill="#42c4ff" />
        <path d="M9 28L21 16 30 23V25Q30 28 26 28" fill="#2198eb" />
        <rect y="9" width="16" height="16" rx="2" fill="#0762b6" />
        <path d="M11 12.5H5v9h6M5 17h5" stroke="white" strokeWidth="2" fill="none" />
      </>
    )
  else if (n.includes('teams'))
    icon = (
      <>
        <circle cx="18" cy="7" r="5" fill="#797bef" />
        <circle cx="27" cy="9" r="3.5" fill="#5555be" />
        <path d="M21 15H31V22Q27 30 21 24" fill="#5555be" />
        <path d="M10 14H25V23C24 33 11 32 10 23Z" fill="#8587ec" />
        <rect y="9" width="16" height="16" rx="2" fill="#4648b5" />
        <path d="M4 13H12M8 13V22" stroke="white" strokeWidth="2.1" />
      </>
    )
  else if (n.includes('sharepoint'))
    icon = (
      <>
        <circle cx="16" cy="11" r="10" fill="#087b7c" />
        <circle cx="23" cy="18" r="8" fill="#0ab4b4" />
        <circle cx="16" cy="24" r="7" fill="#45d4be" />
        <rect y="9" width="16" height="16" rx="2" fill="#006969" />
        <path d="M11 13.5C4 10 3 16 8 17S12 24 5 21" fill="none" stroke="#fff" strokeWidth="2" />
      </>
    )
  else if (n.includes('onedrive'))
    icon = (
      <>
        <circle cx="17" cy="14" r="10" fill="#0948a6" />
        <path d="M5 26A8 8 0 1 1 14 12L27 20L27 26Z" fill="#0a70da" />
        <path d="M2 23 22 13A7 7 0 1 1 25 26H7Q4 26 2 23" fill="#23a6ed" />
        <path d="M2 23 17 15 30 24Q28 26 25 26H7Q4 26 2 23" fill="#2287e0" />
      </>
    )
  else if (n.includes('intune'))
    icon = (
      <>
        <rect x="2" y="5" width="26" height="18" rx="2" fill="#1885d6" />
        <path d="M0 24H30V27H2Z" fill="#1354a1" />
        <path d="M4 7H26L4 20Z" fill="#45c6f7" />
        <rect x="19" y="11" width="12" height="19" rx="2" fill="#18489e" />
        <rect x="21" y="14" width="8" height="12" fill="#41c1f3" />
      </>
    )
  else if (n.includes('entra') || n.includes('azure'))
    icon = (
      <>
        <path d="M16 1 32 22 16 31 0 22Z" fill="#5cbbef" />
        <path d="M0 22 16 1 10 20 16 31Z" fill="#2479ca" />
        <path d="M10 20 32 22 16 31Z" fill="#134d9d" />
      </>
    )
  else if (n.includes('defender') || n.includes('purview'))
    icon = (
      <path
        fill="#196dd9"
        d="M16 1 29 6V16Q29 24 16 31Q3 24 3 16V6ZM16 5V16H7Q7 21 16 26V16H25V9Z"
        fillRule="evenodd"
      />
    )
  else
    icon = (
      <>
        <path fill="#f45326" d="M2 2H15V15H2Z" />
        <path fill="#80bc06" d="M17 2H30V15H17Z" />
        <path fill="#06a5f2" d="M2 17H15V30H2Z" />
        <path fill="#ffb904" d="M17 17H30V30H17Z" />
      </>
    )
  return (
    <svg className="mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      {icon}
    </svg>
  )
}

export function External({
  url,
  children,
  primary = false,
}: {
  url: string
  children: ReactNode
  primary?: boolean
}) {
  return (
    <a className={'btn ' + (primary ? 'primary' : '')} href={url} target="_blank" rel="noopener noreferrer">
      {children}
      <ArrowUpRight size={16} />
    </a>
  )
}
export function SearchBox({
  value,
  change,
  hint,
}: {
  value: string
  change: (value: string) => void
  hint: string
}) {
  return (
    <div className="searchbox">
      <Search size={18} />
      <input
        aria-label={hint}
        placeholder={hint}
        value={value}
        maxLength={80}
        onChange={(event) => change(event.target.value)}
        autoComplete="off"
        spellCheck={false}
      />
      {value && (
        <button aria-label="Rensa sökning" onClick={() => change('')}>
          <X size={16} />
        </button>
      )}
    </div>
  )
}
export function ItemIcon({ entry: { kind, item } }: { entry: Entry }) {
  if (kind === 'services' || kind === 'licenses') return <Mark name={item.name} />
  if (kind === 'users')
    return (
      <span
        className={
          'avatar ' + (['purple', 'blue', 'pink', 'green', 'indigo'][item.name.charCodeAt(0) % 5] || 'blue')
        }
      >
        {initials(item.name)}
      </span>
    )
  return (
    <span className={'avatar square ' + (kind === 'devices' ? 'cyan' : 'purple')}>
      {kind === 'devices' ? <Monitor size={18} /> : <UsersRound size={19} />}
    </span>
  )
}
export function Badge({ item }: { item: Item }) {
  const s = stateOf(item)
  return <span className={'badge ' + s.tone}>{s.label}</span>
}
export function Source({ item }: { item: Item }) {
  return (
    <span className="source">
      {item.source === 'ad' ? (
        <>
          <Server size={13} />
          Lokal AD
        </>
      ) : 'compliance' in item ? (
        'Intune'
      ) : 'type' in item || 'email' in item ? (
        'Entra ID'
      ) : (
        'Microsoft 365'
      )}
    </span>
  )
}
export function EntryRow({ entry, more }: { entry: Entry; more?: ReactNode }) {
  const { open } = useDesk()
  return (
    <button className="entry row" onClick={() => open(entry)}>
      <ItemIcon entry={entry} />
      <span className="grow cut">
        <strong>{entry.item.name}</strong>
        <small>{description(entry.item)}</small>
      </span>
      {more ?? <Source item={entry.item} />}
      <ChevronRight className="chev" size={16} />
    </button>
  )
}
export function Field({
  label,
  value,
  copyable = false,
}: {
  label: string
  value?: string
  copyable?: boolean
}) {
  const { copy } = useDesk()
  return (
    <div className="field">
      <span>{label}</span>
      <b>{value || '–'}</b>
      {copyable && value && (
        <button className="iconbtn" aria-label={'Kopiera ' + label} onClick={() => copy(value)}>
          <Copy size={15} />
        </button>
      )}
    </div>
  )
}
export function DirectoryFeedback({ result }: { result: ReturnType<typeof useDirectory> }) {
  return (
    <>
      {result.pending && (
        <div className="loading" role="status">
          Söker i katalogen …
        </div>
      )}
      {result.issues.map((issue) => (
        <div className="message" key={issue.kind + issue.source}>
          <strong>
            {issue.source === 'ad' ? 'Lokal AD' : 'Microsoft'} · {pages[issue.kind][0]}
          </strong>
          {issue.error.message}
          <button className="textbtn" onClick={issue.retry}>
            {issue.consent ? 'Ge läsåtkomst' : 'Försök igen'}
          </button>
        </div>
      ))}
      {result.limited && (
        <p className="hint">Högst 50 träffar per kategori och källa. Förfina sökningen för att se fler.</p>
      )}
    </>
  )
}
export function OverviewFeedback({ kind }: { kind: 'licenses' | 'services' }) {
  const { loading, problems, refresh, canCloud, setOverlay } = useDesk()
  const error = problems[kind]
  if (!canCloud)
    return (
      <div className="empty">
        <p>Den här vyn kräver Microsoft 365. Anslut i hybridläge för att visa både molnet och lokal AD.</p>
        <button className="btn" onClick={() => setOverlay({ type: 'connection' })}>
          Visa anslutning
        </button>
      </div>
    )
  if (loading[kind]) return <div className="loading">Hämtar från Microsoft …</div>
  if (!error) return null
  return (
    <div className="empty">
      <AlertCircle size={22} />
      <p>{error.message}</p>
      <button className="btn" onClick={() => refresh(kind, error instanceof ConsentRequired)}>
        {error instanceof ConsentRequired ? 'Ge läsåtkomst' : 'Försök igen'}
      </button>
    </div>
  )
}
