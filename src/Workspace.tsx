import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  Clock3,
  History,
  ListFilter,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import {
  guides,
  matches,
  normalize,
  portals,
  portalUrl,
  relative,
  shortcuts,
  singular,
  stateOf,
  type Item,
} from './catalog'
import { keyFor, useDesk, useDirectory, type Entry } from './desk'
import { Badge, DirectoryFeedback, EntryRow, ItemIcon, Mark, OverviewFeedback, SearchBox, Source } from './ui'
import { tools } from './Toolbox'
import type { DirectoryModule, OverviewModule } from './model'

export function Recents({ full = false }: { full?: boolean }) {
  const { history, clearHistory, setOverlay } = useDesk()
  const [, setClock] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setClock((n) => n + 1), 60000)
    return () => clearInterval(timer)
  }, [])
  return (
    <>
      {full && history.length > 0 && (
        <div className="between">
          <span className="hint">Historiken finns bara i den här fliken.</span>
          <button className="textbtn" onClick={clearHistory}>
            Rensa
          </button>
        </div>
      )}
      {!full && (
        <div className="cardhead">
          <h2>
            <History size={19} />
            Senast öppnade
          </h2>
          <button className="textbtn" onClick={() => setOverlay({ type: 'history' })}>
            Visa alla <ArrowRight size={15} />
          </button>
        </div>
      )}
      {history.slice(0, full ? 30 : 5).map((e) => (
        <EntryRow
          key={keyFor(e)}
          entry={e}
          more={
            <>
              <span className="kind">{singular[e.kind]}</span>
              <span className="time">{relative(e.when)}</span>
            </>
          }
        />
      ))}
      {!history.length && (
        <div className="empty">
          <Clock3 size={24} />
          <p>Här visas det du öppnar under sessionen.</p>
        </div>
      )}
    </>
  )
}
function Status() {
  const { services, go, simulated, updated, ad, cloud } = useDesk()
  if (ad && !cloud)
    return (
      <section className="card status-card">
        <div className="cardhead">
          <h2>Lokal Active Directory</h2>
          <button className="textbtn" onClick={() => go('settings')}>
            Inställningar <ArrowRight size={15} />
          </button>
        </div>
        <div className="stack local-summary">
          <div>
            <small>Windows-konto</small>
            <strong>{ad.name}</strong>
          </div>
          <div>
            <small>Domän</small>
            <strong>{ad.domain}</strong>
          </div>
          <p>Kontrollera status, utelåsning och tid för senaste lösenordsbyte från en användarträff.</p>
          <button className="btn" onClick={() => go('users')}>
            Sök i lokal AD <ArrowRight size={15} />
          </button>
        </div>
      </section>
    )
  return (
    <section className="card status-card">
      <div className="cardhead">
        <h2>
          <span className="pulse">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
            >
              <path d="M2 12h5l3-9 4 18 3-9h5" />
            </svg>
          </span>
          Driftstatus
        </h2>
        <button className="textbtn" onClick={() => go('services')}>
          Visa alla <ArrowRight size={15} />
        </button>
      </div>
      <OverviewFeedback kind="services" />
      {services?.slice(0, 5).map((service) => (
        <ServiceRow key={service.id} item={service} />
      ))}
      {services?.length === 0 && <p className="empty">Inga tjänster att visa.</p>}
      {!!services?.length && !simulated && (
        <p className="last">Uppdaterad {new Date(updated).toLocaleTimeString('sv-SE')}</p>
      )}
    </section>
  )
}
function ServiceRow({ item }: { item: Item }) {
  const { open } = useDesk()
  return (
    <button className="row service" onClick={() => open({ kind: 'services', item })}>
      <Mark name={item.name} size={25} />
      <strong className="grow cut">{item.name.replace(' for Business', '')}</strong>
      <Badge item={item} />
    </button>
  )
}
export function Dashboard() {
  const { setOverlay, chosen, action } = useDesk()
  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <h2>Vad vill du felsöka?</h2>
          <button
            className="global-search"
            onClick={() => setOverlay({ type: 'search' })}
            aria-label="Sök överallt"
          >
            <Search size={21} />
            <span className="grow widehint">Sök användare, grupper, enheter eller verktyg…</span>
            <span className="grow shorthint">Sök i hela arbetsytan…</span>
            <kbd>Ctrl K</kbd>
          </button>
        </div>
      </section>
      <section className="quick">
        <div className="between">
          <h2>Snabbåtgärder</h2>
          <button className="textbtn muted" onClick={() => setOverlay({ type: 'customize' })}>
            <SlidersHorizontal size={15} />
            Anpassa
          </button>
        </div>
        <div className="quickgrid">
          {chosen.map((id) => {
            const item = shortcuts.find((s) => s.id === id)!
            return (
              <button key={id} className="card quickitem" onClick={() => action(id)}>
                <span className={'tile ' + item.color}>
                  <item.icon size={22} />
                </span>
                <ChevronRight size={16} className="chev" />
                <strong>{item.title}</strong>
              </button>
            )
          })}
        </div>
      </section>
      <div className="twocol">
        <section className="card recents">
          <Recents />
        </section>
        <Status />
      </div>
      <PortalList compact />
    </>
  )
}

export function PortalList({ compact = false }: { compact?: boolean }) {
  const { go } = useDesk()
  return (
    <section className={'portals ' + (compact ? 'compact' : '')}>
      {compact ? (
        <div className="between">
          <h2>Adminportaler</h2>
          <button className="textbtn" onClick={() => go('portals')}>
            Visa alla <ArrowRight size={15} />
          </button>
        </div>
      ) : (
        <p className="hint">
          Öppnas i en ny flik. Kontrollera alltid organisation och konto i respektive portal.
        </p>
      )}
      <div className="portalgrid">
        {portals.slice(0, compact ? 5 : portals.length).map(([name, , info]) => (
          <a
            href={portalUrl(name)}
            className="card portal"
            target="_blank"
            rel="noopener noreferrer"
            key={name}
          >
            <Mark name={name} />
            <span className="grow">
              <strong>{name}</strong>
              {!compact && <small>{info}</small>}
            </span>
            <ArrowUpRight size={16} />
          </a>
        ))}
      </div>
    </section>
  )
}

function Grid({ kind, items }: { kind: DirectoryModule | 'licenses'; items: Item[] }) {
  const { open } = useDesk()
  return (
    <div className="table">
      <div className="table-row table-head">
        <span>{singular[kind]}</span>
        <span>
          {{ users: 'Avdelning', devices: 'Operativsystem', groups: 'E-post', licenses: 'Tilldelade' }[kind]}
        </span>
        <span>Källa</span>
        <span>{kind === 'groups' ? 'Typ' : 'Status'}</span>
        <span />
      </div>
      {items.map((item) => {
        const entry = { kind, item }
        return (
          <button key={keyFor(entry)} className="table-row" onClick={() => open(entry)}>
            <span className="table-name">
              <ItemIcon entry={entry} />
              <span className="cut">
                <strong>{item.name}</strong>
                <small>
                  {'department' in item
                    ? item.email
                    : 'user' in item
                      ? item.user
                      : 'sku' in item
                        ? item.sku
                        : ''}
                </small>
              </span>
            </span>
            <span className="cut">
              {'department' in item
                ? item.department || '–'
                : 'os' in item
                  ? item.os
                  : 'email' in item
                    ? item.email || '–'
                    : 'used' in item
                      ? item.used + ' av ' + item.total
                      : ''}
            </span>
            <Source item={item} />
            <Badge item={item} />
            <ChevronRight size={16} className="chev" />
          </button>
        )
      })}
    </div>
  )
}
export function Directory({ kind }: { kind: DirectoryModule }) {
  const { simulated, cloud, ad } = useDesk()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('')
  const result = useDirectory(q, kind)
  const items = result.entries.map((e) => e.item)
  const statuses = [...new Set(items.map((item) => stateOf(item).label))]
  const shown = items.filter((item) => !filter || stateOf(item).label === filter)
  return (
    <section className="card directory">
      <div className="filters">
        <SearchBox
          hint={
            {
              users: 'Sök på namn, e-post eller UPN',
              devices: 'Sök på enhetsnamn',
              groups: 'Sök på gruppnamn eller e-post',
            }[kind]
          }
          value={q}
          change={(v) => {
            setQ(v)
            setFilter('')
          }}
        />
        <label className="filter">
          <ListFilter size={16} />
          <select aria-label="Filtrera resultat" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">{kind === 'groups' ? 'Alla typer' : 'Alla statusar'}</option>
            {statuses.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="subhead">
        <span>{shown.length} träffar</span>
        <span>
          {simulated || ad ? 'Lokal AD' : ''}
          {simulated || (ad && cloud) ? ' + ' : ''}
          {simulated || cloud ? (kind === 'devices' ? 'Intune' : 'Entra ID') : ''}
        </span>
      </div>
      <DirectoryFeedback result={result} />
      {shown.length ? (
        <Grid kind={kind} items={shown} />
      ) : (
        !result.pending && (
          <div className="empty">
            <Search size={24} />
            <p>
              {!simulated && q.trim().length < 2
                ? 'Skriv minst två tecken från början av namnet för att söka.'
                : 'Inga träffar. Prova ett annat sökord.'}
            </p>
          </div>
        )
      )}
    </section>
  )
}
export function Overview({ kind }: { kind: OverviewModule }) {
  const { services, licenses, refresh, loading, canCloud, updated, simulated } = useDesk()
  const [q, setQ] = useState('')
  const rows = (kind === 'licenses' ? licenses : services)?.filter((item) => matches(item, q))
  return (
    <section className="card directory">
      {canCloud && (
        <div className="filters">
          <SearchBox
            hint={'Sök bland ' + (kind === 'licenses' ? 'licenser' : 'tjänster')}
            value={q}
            change={setQ}
          />
          <button className="btn" disabled={loading[kind]} onClick={() => refresh(kind)}>
            <RefreshCw size={16} />
            Uppdatera
          </button>
        </div>
      )}
      <OverviewFeedback kind={kind} />
      {rows && (
        <>
          <div className="subhead">
            <span>{rows.length} träffar</span>
            <span>
              {simulated
                ? 'Exempeldata'
                : kind === 'services'
                  ? 'Uppdaterad ' + new Date(updated).toLocaleTimeString('sv-SE')
                  : 'Microsoft 365'}
            </span>
          </div>
          {kind === 'licenses' ? (
            <Grid kind={kind} items={rows} />
          ) : (
            rows.map((item) => <ServiceRow key={item.id} item={item} />)
          )}
          {!rows.length && <p className="empty">Inga träffar.</p>}
        </>
      )}
    </section>
  )
}

export function Finder({ term }: { term?: string }) {
  const { action, history, open, services, licenses, setOverlay, simulated } = useDesk()
  const [q, setQ] = useState(term || '')
  const [index, setIndex] = useState(0)
  const result = useDirectory(q)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    input.current?.focus()
  }, [])
  const value = normalize(q)
  const options = [...tools, ...guides].filter(
    (t) =>
      !value || normalize(t.title + ' ' + ('description' in t ? t.description : t.intro)).includes(value),
  )
  const extra: Entry[] = [
    ...(services || []).map((item) => ({ kind: 'services' as const, item })),
    ...(licenses || []).map((item) => ({ kind: 'licenses' as const, item })),
  ]
  const entries: Entry[] = value
    ? [...result.entries, ...extra.filter((e) => matches(e.item, value))]
    : history.slice(0, 4)
  const actions = value ? options : options.slice(0, 4)
  const length = entries.length + actions.length
  const selected = index >= length ? 0 : index
  function move(delta: number) {
    if (!length) return
    const next = (selected + length + delta) % length
    setIndex(next)
    list.current?.querySelectorAll('button[data-result]')[next]?.scrollIntoView({ block: 'nearest' })
  }
  return (
    <div className="finder">
      <div className="findline">
        <Search size={21} />
        <input
          ref={input}
          placeholder="Sök användare, grupper, enheter eller verktyg…"
          aria-label="Sök överallt"
          value={q}
          maxLength={80}
          spellCheck={false}
          autoComplete="off"
          onChange={(e) => {
            setQ(e.target.value)
            setIndex(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              move(e.key === 'ArrowUp' ? -1 : 1)
            }
            if (e.key === 'Enter' && length && !result.pending) {
              e.preventDefault()
              if (entries[selected]) open(entries[selected])
              else action(actions[selected - entries.length].id)
            }
          }}
        />
        <button className="iconbtn" aria-label="Stäng sökning" onClick={() => setOverlay(null)}>
          <X size={20} />
        </button>
      </div>
      <div className="results" ref={list}>
        {!simulated && <p className="hint">Katalogsökning från två tecken. Använd början av namnet.</p>}
        <DirectoryFeedback result={result} />
        {entries.length > 0 && <h3>{value ? 'Sökresultat' : 'Senast öppnade'}</h3>}
        {entries.map((entry, i) => (
          <button
            key={keyFor(entry)}
            className={'row ' + (selected === i ? 'focus' : '')}
            data-result
            onClick={() => open(entry)}
          >
            <ItemIcon entry={entry} />
            <strong className="grow cut">{entry.item.name}</strong>
            <Source item={entry.item} />
            <ChevronRight size={16} />
          </button>
        ))}
        {!!actions.length && <h3>Verktyg och guider</h3>}
        {actions.map((t, i) => (
          <button
            className={'row ' + (selected === entries.length + i ? 'focus' : '')}
            key={t.id}
            data-result
            onClick={() => action(t.id)}
          >
            <t.icon size={20} />
            <strong className="grow">{t.title}</strong>
            <ChevronRight size={16} />
          </button>
        ))}
        {!length && !result.pending && <p className="empty">Inget matchar sökningen.</p>}
      </div>
      <div className="findfoot">
        <kbd>↑</kbd>
        <kbd>↓</kbd> Navigera <kbd>Enter</kbd> Öppna <kbd>Esc</kbd> Stäng
      </div>
    </div>
  )
}
