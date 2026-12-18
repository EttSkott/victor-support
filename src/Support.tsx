import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import {
  ArrowRight,
  Check,
  ChevronRight,
  CircleCheck,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  Headset,
  Info,
  Layers,
  Laptop,
  LockKeyhole,
  MonitorUp,
  Network,
  Server,
  ShieldCheck,
  X,
} from 'lucide-react'
import { guides, isIssue, pages, portalUrl, shortcuts, singular, type Item } from './catalog'
import { clientPreset, repo, useDesk, windowsUrl, type Entry } from './desk'
import { ConsentRequired, redirectUri, scopes } from './microsoft'
import type { User } from './model'
import { Badge, EntryRow, External, Field, ItemIcon, Mark, OverviewFeedback, Source } from './ui'
import { Finder, Recents } from './Workspace'

function Instructions({ hybrid = false }: { hybrid?: boolean }) {
  const { copy } = useDesk()
  const url = hybrid ? 'http://localhost:47321/redirect.html' : redirectUri()
  return (
    <details className="instructions">
      <summary>Så registrerar du Victor i Entra</summary>
      <ol>
        <li>
          Öppna{' '}
          <a href="https://entra.microsoft.com/" target="_blank" rel="noopener noreferrer">
            Microsoft Entra <ExternalLink size={13} />
          </a>
          . Välj Appregistreringar och Ny registrering i rätt organisation.
        </li>
        <li>Ange Victor som namn och välj endast konton i den egna katalogen.</li>
        <li>
          Välj plattformen Ensidesprogram (SPA). Kopiera exakt den här returadressen.
          <button type="button" className="copyline" onClick={() => copy(url)}>
            <code>{url}</code>
            <Copy size={15} />
          </button>
        </li>
        <li>
          Registrera appen och kopiera dess program-ID (klient-ID) från Översikt. En klienthemlighet behövs
          aldrig.
        </li>
        <li>
          Lägg till delegerade Microsoft Graph-behörigheter för de vyer ni behöver. Låt er administratör
          godkänna de som kräver det.
        </li>
      </ol>
      <div className="scopes">
        <span>Inloggning</span>
        <code>User.Read</code>
        {Object.entries(scopes).map(([k, v]) => (
          <div key={k}>
            <span>{pages[k as keyof typeof scopes][0]}</span>
            <code>{v}</code>
          </div>
        ))}
        <span>Medlemmar¹</span>
        <code>User.ReadBasic.All</code>
      </div>
      <p>¹ Utöver gruppbehörigheten om User.Read.All saknas. Microsofts roller och licenser gäller också.</p>
    </details>
  )
}
function ConnectionPanel() {
  const { simulated, organization, mode, ad, cloud, disconnect, config, signIn, busy, localReady } = useDesk()
  const [target, setTarget] = useState<'cloud' | 'ad' | 'hybrid'>(localReady ? 'ad' : 'cloud')
  const [domain, setDomain] = useState(config.domain)
  const [client, setClient] = useState(clientPreset || config.clientId)
  const [remember, setRemember] = useState(!!config.domain)
  const [error, setError] = useState('')
  const local = target !== 'cloud'
  const microsoft = target !== 'ad'
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setError('')
    try {
      await signIn(target, { domain: domain.trim(), clientId: client.trim() }, remember)
    } catch (e) {
      setError((e as Error).message)
    }
  }
  if (!simulated)
    return (
      <div className="stack">
        <div className="message">
          <strong>
            {organization} · {mode}
          </strong>
          Du har läsåtkomst enligt dina behörigheter i respektive katalog.
        </div>
        {cloud && (
          <>
            <Field label="Microsoft-konto" value={cloud.email} />
            <Field label="Tenant-ID" value={cloud.tenantId} copyable />
          </>
        )}
        {ad && (
          <>
            <Field label="Windows-konto" value={ad.name} />
            <Field label="AD-domän" value={ad.domain} />
          </>
        )}
        <p className="hint">
          Koppla från för att byta miljö. Övriga Microsoft-sessioner påverkas inte. Stäng Windows-komponenten
          med Ctrl+C när du är klar.
        </p>
        <button className="btn" onClick={disconnect}>
          Koppla från
        </button>
      </div>
    )
  return (
    <form className="stack" onSubmit={submit}>
      <p>Välj var organisationens användare och enheter hanteras.</p>
      <div className="modes">
        {(
          [
            ['cloud', 'Moln', Cloud],
            ['hybrid', 'Hybrid', Layers],
            ['ad', 'Lokal AD', Server],
          ] as const
        ).map(([value, label, Icon]) => (
          <button
            key={value}
            type="button"
            disabled={busy}
            className={target === value ? 'selected' : ''}
            onClick={() => {
              setTarget(value)
              setError('')
            }}
            aria-pressed={target === value}
          >
            <Icon size={20} />
            {label}
          </button>
        ))}
      </div>
      {local && !localReady && (
        <div className="localinfo">
          <h3>Öppna Victor på domännätet</h3>
          <p>
            Windows-paketet läser lokal AD med ditt Windows-konto. Använd en domänansluten dator med RSAT och
            kontakt med domänen.
          </p>
          <ol>
            <li>Hämta paketet och låt IT granska det innan användning.</li>
            <li>
              Packa upp och kör <code>windows\Start-Victor.ps1</code> i Windows PowerShell 5.1 (64 bitar)
              enligt er skriptpolicy.
            </li>
            <li>
              Välj {target === 'hybrid' ? 'Hybrid' : 'Lokal AD'} i den lokala fliken. Om fliken laddats om,
              tryck O i Windows-komponenten.
            </li>
          </ol>
          <div className="wrap">
            <a className="btn primary" href={windowsUrl}>
              <Download size={16} />
              Hämta för Windows
            </a>
            <External url={repo + '/tree/main/windows'}>Instruktioner</External>
          </div>
        </div>
      )}
      {local && localReady && (
        <p className="message">
          {target === 'hybrid'
            ? 'Sökningar skickas till både din lokala AD-domän och Microsoft-miljön. Kontrollera att de hör till samma organisation.'
            : 'Victor använder domänen för ditt inloggade Windows-konto.'}
        </p>
      )}
      {microsoft && (!local || localReady) && (
        <>
          <label className="formlabel">
            Domän eller tenant-ID
            <input
              placeholder="foretag.se"
              autoComplete="off"
              disabled={busy}
              required
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
            />
          </label>
          {clientPreset ? (
            <Field label="Förvalt klient-ID" value={clientPreset} />
          ) : (
            <label className="formlabel">
              Klient-ID
              <input
                spellCheck={false}
                autoComplete="off"
                placeholder="Program-ID från Microsoft Entra"
                disabled={busy}
                required
                value={client}
                onChange={(e) => setClient(e.target.value)}
              />
            </label>
          )}
          <label className="check">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            Kom ihåg domän och klient-ID i den här webbläsaren
          </label>
        </>
      )}
      {microsoft && <Instructions hybrid={local} />}
      {error && (
        <div className="message error" role="alert">
          {error}
        </div>
      )}
      {(!local || localReady) && (
        <>
          <button className="btn primary submit" disabled={busy} type="submit">
            {busy ? (
              'Ansluter …'
            ) : microsoft ? (
              <>
                <Mark size={18} />
                Logga in med Microsoft
              </>
            ) : (
              <>
                <Server size={17} />
                Anslut till lokal AD
              </>
            )}
          </button>
          <p className="fine">
            <LockKeyhole size={14} />
            {microsoft
              ? 'Använd endast klient-ID som din organisation har godkänt. Microsoft sköter inloggningen. Driftstatus hämtas efter anslutning.'
              : 'Endast läsning med dina befintliga behörigheter.'}
          </p>
        </>
      )}
    </form>
  )
}

function date(value?: string) {
  return value && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString('sv-SE') : undefined
}
function GroupMembers({ item }: { item: Item }) {
  const { members } = useDesk()
  const [users, setUsers] = useState<User[]>()
  const [error, setError] = useState<Error>()
  const [busy, setBusy] = useState(false)
  async function show() {
    setBusy(true)
    try {
      setUsers(await members(item, error instanceof ConsentRequired))
      setError(undefined)
    } catch (e) {
      setError(e as Error)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div>
      {error && <p className="message error">{error.message}</p>}
      {!users ? (
        <button className="btn" onClick={show} disabled={busy}>
          {busy ? 'Hämtar …' : error instanceof ConsentRequired ? 'Ge läsåtkomst' : 'Visa gruppmedlemmar'}
        </button>
      ) : (
        <>
          <h3>Direkta användarmedlemmar</h3>
          <p className="hint">
            Högst 50 personer. {item.source === 'ad' ? 'Visar samma domän, exklusive primärgrupp.' : ''}
          </p>
          {users.map((user) => (
            <EntryRow key={user.id} entry={{ item: user, kind: 'users' }} />
          ))}
          {!users.length && <p>Inga synliga användare.</p>}
        </>
      )}
    </div>
  )
}
function CompareUser({ user }: { user: User }) {
  const { counterpart, open } = useDesk()
  const [other, setOther] = useState<User>()
  const [failure, setFailure] = useState<Error>()
  const [loading, setLoading] = useState(false)
  async function compare() {
    setLoading(true)
    try {
      setOther(await counterpart(user, failure instanceof ConsentRequired))
      setFailure(undefined)
    } catch (e) {
      setFailure(e as Error)
    } finally {
      setLoading(false)
    }
  }
  if (!other)
    return (
      <div className="stack">
        {failure && <p className="message error">{failure.message}</p>}
        <button className="btn" onClick={compare} disabled={loading}>
          <Layers size={16} />
          {loading
            ? 'Söker …'
            : failure instanceof ConsentRequired
              ? 'Ge läsåtkomst'
              : 'Jämför AD och Entra ID'}
        </button>
      </div>
    )
  const [local, cloud] = user.source === 'ad' ? [user, other] : [other, user]
  const enabled = (u: User) => (u.enabled === null ? 'Okänt' : u.enabled ? 'Aktivt' : 'Inaktiverat')
  return (
    <section className="comparison">
      <h3>Hybridkontroll</h3>
      <p className="hint">Samma UPN i båda katalogerna. Verifiera identiteten separat.</p>
      <Field label="Lokal AD" value={enabled(local) + (local.locked ? ' · Utelåst' : '')} />
      <Field label="Entra ID" value={enabled(cloud)} />
      <Field label="Senaste AD-synk" value={date(cloud.lastSynced)} />
      {local.enabled !== null && cloud.enabled !== null && local.enabled !== cloud.enabled && (
        <p className="message error">Kontots status skiljer sig mellan katalogerna.</p>
      )}
      <button className="textbtn" onClick={() => open({ kind: 'users', item: other })}>
        Öppna träffen i {other.source === 'ad' ? 'lokal AD' : 'Entra ID'} <ArrowRight size={14} />
      </button>
    </section>
  )
}
function Detail({ entry }: { entry: Entry }) {
  const { kind, item } = entry
  const { licenses, setOverlay, simulated, ad, cloud, go, refresh, problems, loading } = useDesk()
  const local = item.source === 'ad'
  const directory = kind === 'users' || kind === 'groups'
  const portal = kind === 'devices' ? 'Intune' : directory ? 'Entra ID' : 'Microsoft 365'
  const basic = 'licenseIds' in item && item.enabled === null
  return (
    <div className="stack">
      <div className="identity">
        <ItemIcon entry={entry} />
        <div className="grow">
          <h3>{item.name}</h3>
          <Source item={item} />
        </div>
        {!basic && <Badge item={item} />}
      </div>
      <div>
        {'email' in item && <Field label="E-post" value={item.email} copyable />}
        {'licenseIds' in item && (
          <>
            <Field label="UPN" value={item.upn} copyable />
            {!basic && (
              <>
                <Field label="Avdelning" value={item.department} />
                <Field label="Befattning" value={item.jobTitle} />
                <Field label="Telefon" value={item.phone} copyable />
                {local && (
                  <>
                    <Field
                      label="Utelåst"
                      value={item.locked === undefined ? undefined : item.locked ? 'Ja' : 'Nej'}
                    />
                    <Field label="Inloggning (ca)" value={date(item.lastLogon)} />
                  </>
                )}
                <Field label="Lösenord ändrat" value={date(item.passwordSet)} />
                {!local && (
                  <Field
                    label="Licenser"
                    value={
                      item.licenseIds
                        .map((id) => licenses?.find((l) => l.id === id)?.name || id)
                        .join(', ') || 'Inga tilldelade'
                    }
                  />
                )}
              </>
            )}
          </>
        )}
        {'type' in item && <Field label="Beskrivning" value={item.description} />}
        {directory && !local && !basic && (
          <Field
            label="AD-synk"
            value={
              'onPremisesSyncEnabled' in item && item.onPremisesSyncEnabled
                ? 'Aktiv · ' + (date(item.lastSynced) || 'Tid okänd')
                : 'onPremisesSyncEnabled' in item && item.onPremisesSyncEnabled === false
                  ? 'Avstängd'
                  : 'Ingen uppgift'
            }
          />
        )}
        {'os' in item && (
          <>
            <Field label="Operativsystem" value={item.os + ' ' + item.version} />
            {local ? (
              <Field label="Inloggning (ca)" value={date(item.lastLogon)} />
            ) : (
              <>
                <Field label="Användare" value={item.user} copyable />
                <Field label="Modell" value={item.model} />
                <Field label="Serienummer" value={item.serial} copyable />
                <Field label="Senaste synk" value={date(item.lastSync)} />
              </>
            )}
          </>
        )}
        {'distinguishedName' in item && <Field label="AD-sökväg" value={item.distinguishedName} copyable />}
        {'sku' in item && (
          <>
            <Field label="Produktkod" value={item.sku} copyable />
            <Field label="Tilldelade" value={item.used + ' av ' + item.total} />
          </>
        )}
        {'status' in item && <Field label="Microsoft-status" value={item.status} />}
        <Field label="Objekt-ID" value={item.id} copyable />
      </div>
      {'licenseIds' in item &&
        !local &&
        !!item.licenseIds.length &&
        !licenses &&
        (problems.licenses || loading.licenses ? (
          <OverviewFeedback kind="licenses" />
        ) : (
          <button className="textbtn" onClick={() => refresh('licenses')}>
            Hämta licensnamn från Microsoft
          </button>
        ))}
      {'type' in item && <GroupMembers item={item} />}
      {'licenseIds' in item && (
        <>
          {!basic && (simulated || (ad && cloud)) && item.upn && <CompareUser user={item} />}
          {basic && (
            <button
              className="textbtn"
              onClick={() => setOverlay({ type: 'search', term: item.upn || item.email || item.name })}
            >
              Sök efter samma konto i katalogen <ArrowRight size={14} />
            </button>
          )}
          <div className="wrap">
            {guides.slice(0, 2).map((g) => (
              <button
                key={g.id}
                className="btn"
                onClick={() => setOverlay({ type: 'guide', id: g.id, user: item })}
              >
                <g.icon size={16} />
                {g.title}
              </button>
            ))}
          </div>
        </>
      )}
      {'user' in item && item.user && (
        <button className="textbtn" onClick={() => setOverlay({ type: 'search', term: item.user })}>
          Sök användaren <ArrowRight size={15} />
        </button>
      )}
      {local ? (
        <button className="btn" onClick={() => go('tools', 'commands')}>
          Visa lokala kommandon
        </button>
      ) : (
        <>
          <p className="fine">
            {simulated
              ? 'Demouppgifterna är fiktiva. Portalen öppnas i en riktig Microsoft-miljö.'
              : 'Kontrollera organisation och konto i portalen innan du gör en ändring.'}
          </p>
          <External url={portalUrl(portal)} primary>
            Öppna {portal}
          </External>
        </>
      )}
    </div>
  )
}
export function Guides() {
  const { action } = useDesk()
  return (
    <div className="guidegrid">
      {guides.map((g) => (
        <button key={g.id} className="card guidecard" onClick={() => action(g.id)}>
          <span className={'tile ' + g.color}>
            <g.icon size={21} />
          </span>
          <span className="grow">
            <strong>{g.title}</strong>
            <small>{g.intro}</small>
          </span>
          <ChevronRight size={17} />
        </button>
      ))}
    </div>
  )
}
function Guide({ id, user }: { id: string; user?: User }) {
  const g = guides.find((g) => g.id === id)!
  const { ad, cloud } = useDesk()
  const local = id === 'password' && (user?.source === 'ad' || (ad && !cloud))
  const steps = local
    ? [
        g.steps[0],
        'Kontrollera om kontot är låst och när lösenordet ändrades. Bekräfta rätt domän och objekt-ID.',
        'En behörig tekniker kan öppna Active Directory-användare och -datorer och välja rätt konto. Följ organisationens rutin för återställning.',
        g.steps[3],
      ]
    : g.steps
  return (
    <div className="stack">
      {user && <Field label="Konto" value={user.upn || user.email || user.name} copyable />}
      <p>{g.intro}</p>
      <p className="message">Checklista för teknikern. Inga ändringar görs från Victor.</p>
      {steps.map((s) => (
        <label key={s} className="check step">
          <input type="checkbox" />
          {s}
        </label>
      ))}
      {!local && (
        <External url={portalUrl(g.portal)} primary>
          Öppna {g.portal}
        </External>
      )}
    </div>
  )
}
export function Remote() {
  const { copy } = useDesk()
  const message =
    'Hej! Jag kan hjälpa dig via en fjärrsupportsession. Bekräfta ärendet med vår support och stäng känsliga dokument innan du godkänner skärmdelning. Du kan avbryta när som helst.'
  return (
    <div className="stack">
      <div className="message">
        <ShieldCheck size={19} />
        Verifiera ärendet och be om samtycke före anslutning. Använd en lösning som organisationen har
        godkänt.
      </div>
      <div className="guidegrid">
        <section className="card block stack">
          <span className="tile blue">
            <Headset />
          </span>
          <h2>TeamViewer</h2>
          <p>
            Skapa en supportsession i TeamViewer på datorn eller webben. Dela sessionslänken via er godkända
            kanal och invänta användarens godkännande.
          </p>
          <External url="https://web.teamviewer.com/" primary>
            Öppna TeamViewer
          </External>
        </section>
        <section className="card block stack">
          <span className="tile purple">
            <MonitorUp />
          </span>
          <h2>Windows Snabbhjälp</h2>
          <p>
            Öppna Snabbhjälp på båda datorerna med <kbd>Ctrl</kbd> + <kbd>Windows</kbd> + <kbd>Q</kbd>. Välj
            Hjälp någon, logga in och lämna koden till användaren.
          </p>
          <External url="https://support.microsoft.com/sv-se/search/results?query=Snabbhj%C3%A4lp">
            Microsoft Support
          </External>
        </section>
      </div>
      <div className="card block stack">
        <h2>Introduktion till användaren</h2>
        <p>{message}</p>
        <div>
          <button className="btn" onClick={() => copy(message)}>
            <Copy size={16} />
            Kopiera text
          </button>
        </div>
      </div>
    </div>
  )
}
function Customize() {
  const { chosen, customize } = useDesk()
  const [ids, set] = useState(chosen)
  return (
    <div className="stack">
      <p>Välj upp till sex genvägar i den ordning du vill visa dem.</p>
      <div className="choices">
        {shortcuts.map((s) => {
          const i = ids.indexOf(s.id)
          return (
            <button
              key={s.id}
              aria-pressed={i >= 0}
              disabled={i < 0 && ids.length >= 6}
              onClick={() => set(i >= 0 ? ids.filter((id) => id !== s.id) : [...ids, s.id])}
            >
              <s.icon size={17} />
              {s.title}
              <b>{i >= 0 ? i + 1 : null}</b>
            </button>
          )
        })}
      </div>
      <button className="btn primary" disabled={!ids.length} onClick={() => customize(ids)}>
        <Check size={16} />
        Spara genvägar
      </button>
    </div>
  )
}
export function Settings() {
  const { simulated, mode, config, forget, organization, setOverlay, clearHistory, notify } = useDesk()
  return (
    <div className="stack">
      <section className="card block stack">
        <h2>Organisation</h2>
        <Field label="Anslutning" value={organization + ' · ' + mode} />
        <div className="wrap">
          <button className="btn primary" onClick={() => setOverlay({ type: 'connection' })}>
            {simulated ? 'Anslut domän' : 'Visa anslutning'}
          </button>
          {config.domain && (
            <button className="btn" onClick={forget}>
              Glöm {config.domain}
            </button>
          )}
        </div>
        <Instructions />
      </section>
      <section className="card block stack">
        <h2>Din arbetsyta</h2>
        <p>Genvägar sparas i webbläsaren. Historik och katalogsvar försvinner när du laddar om fliken.</p>
        <div className="wrap">
          <button className="btn" onClick={() => setOverlay({ type: 'customize' })}>
            Anpassa genvägar
          </button>
          <button
            className="btn"
            onClick={() => {
              clearHistory()
              notify('Historiken är rensad')
            }}
          >
            Rensa historik
          </button>
        </div>
      </section>
    </div>
  )
}
function Help() {
  return (
    <div className="stack help">
      <h3>
        <Laptop size={18} />
        Använd Victor
      </h3>
      <p>
        Tryck Ctrl+K för att söka i hela arbetsytan. Välj en träff för att se detaljer och kopiera uppgifter.
        Demomiljön visar fiktiva exempel från både Entra och lokal AD.
      </p>
      <h3>
        <Network size={18} />
        Anslut en organisation
      </h3>
      <p>
        Välj Moln för Entra och Intune. För AD och hybrid kör du Windows-paketet på domännätet. I hybrid visas
        separata träffar per källa. Bekräfta alltid kontots identitet.
      </p>
      <h3>
        <Info size={18} />
        Var behandlas uppgifterna?
      </h3>
      <p>
        Victor läser kataloger i webbläsaren. DNS-kontroller skickar domännamnet till Google Public DNS vid
        aktivt val, även i demoläge. Externa länkar öppnar riktiga tjänster.
      </p>
      <External url={repo}>Dokumentation på GitHub</External>
    </div>
  )
}
function Alerts() {
  const { services, simulated } = useDesk()
  const issues = services?.filter(isIssue)
  return (
    <>
      <OverviewFeedback kind="services" />
      {simulated && <p className="hint">Exempel från demomiljön</p>}
      {issues?.map((s) => (
        <EntryRow entry={{ item: s, kind: 'services' }} more={<Badge item={s} />} key={s.id} />
      ))}
      {issues?.length === 0 && (
        <div className="empty">
          <CircleCheck size={22} />
          Inga rapporterade driftstörningar.
        </div>
      )}
    </>
  )
}
export function Dialogs() {
  const { overlay, setOverlay, simulated, toast, busy } = useDesk()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    if (overlay?.type === 'search') dialog.querySelector('input')?.focus()
    return () => dialog.close()
  }, [])
  if (!overlay) return null
  let body: ReactNode, title: string
  switch (overlay.type) {
    case 'connection':
      title = simulated ? 'Anslut domän' : 'Din anslutning'
      body = <ConnectionPanel />
      break
    case 'alerts':
      title = 'Aviseringar'
      body = <Alerts />
      break
    case 'customize':
      title = 'Anpassa snabbåtgärder'
      body = <Customize />
      break
    case 'history':
      title = 'Senast öppnade'
      body = <Recents full />
      break
    case 'help':
      title = 'Hjälp och information'
      body = <Help />
      break
    case 'guide':
      title = guides.find((g) => g.id === overlay.id)!.title
      body = <Guide id={overlay.id} user={overlay.user} />
      break
    case 'detail':
      title = singular[overlay.entry.kind]
      body = <Detail key={overlay.entry.item.id} entry={overlay.entry} />
      break
    case 'search':
      title = 'Sök överallt'
      body = <Finder term={overlay.term} />
      break
  }
  return (
    <dialog
      ref={ref}
      className={overlay.type === 'search' ? 'searchdialog' : ''}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) setOverlay(null)
      }}
      onClick={(e) => {
        if (e.target === ref.current && !busy) setOverlay(null)
      }}
    >
      <div className="dialogbody">
        {overlay.type !== 'search' && (
          <div className="between dialoghead">
            <h2>{title}</h2>
            <button className="iconbtn" aria-label="Stäng" disabled={busy} onClick={() => setOverlay(null)}>
              <X size={20} />
            </button>
          </div>
        )}
        {body}
        {toast && (
          <div className="toast" role="status">
            {toast}
          </div>
        )}
      </div>
    </dialog>
  )
}
