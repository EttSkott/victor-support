import {
  Bell,
  ChevronDown,
  ChevronsUpDown,
  Cloud,
  Link2,
  Menu,
  PanelLeft,
  Plus,
  Search,
  Server,
  X,
} from 'lucide-react'
import { initials, isIssue, pages, type Page } from './catalog'
import { Context, useController, useDesk } from './desk'
import { Dashboard, Directory, Overview, PortalList } from './Workspace'
import { Toolbox } from './Toolbox'
import { Dialogs, Guides, Remote, Settings } from './Support'
import { Mark } from './ui'

function Navigation() {
  const { menu, setMenu, page, go, services, organization, mode, ad, cloud, setOverlay, collapsed } =
    useDesk()
  const issues = services?.filter(isIssue).length
  function link(key: Page) {
    const [label, Icon] = pages[key]
    return (
      <button
        key={key}
        className={'navitem ' + (key === page ? 'active' : '')}
        aria-current={page === key ? 'page' : undefined}
        title={label}
        onClick={() => {
          if (key === 'help') {
            setMenu(false)
            setOverlay({ type: 'help' })
          } else go(key)
        }}
      >
        <Icon size={19} />
        <span>{label}</span>
        {key === 'services' && !!issues && <b className="alert-count">{issues}</b>}
      </button>
    )
  }
  const who = cloud?.name || ad?.name || 'Supporttekniker'
  return (
    <>
      {menu && <button className="scrim" onClick={() => setMenu(false)} aria-label="Stäng navigering" />}
      <aside className={menu ? 'visible' : ''}>
        <div className="brand">
          <button onClick={() => go('home')} title="Victor">
            <img src="./victor.svg" alt="" />
            <span>Victor</span>
          </button>
          <button className="iconbtn mobile" aria-label="Stäng menyn" onClick={() => setMenu(false)}>
            <X size={20} />
          </button>
        </div>
        <button
          className="tenant"
          title={organization}
          onClick={() => {
            setMenu(false)
            setOverlay({ type: 'connection' })
          }}
        >
          {ad && !cloud ? <Server size={21} /> : <Mark size={23} />}
          <span className="grow cut">
            <strong>{organization}</strong>
            <small>{mode}</small>
          </span>
          <ChevronsUpDown size={16} />
        </button>
        <nav aria-label="Huvudmeny">
          <h3>Arbetsyta</h3>
          {link('home')}
          {link('users')}
          {link('groups')}
          {link('devices')}
          {link('licenses')}
          {link('services')}
          <h3>Support</h3>
          {link('tools')}
          {link('remote')}
          {link('portals')}
          {link('guides')}
        </nav>
        <div className="navbottom">
          {link('settings')}
          {link('help')}
        </div>
        <button className="person" onClick={() => go('settings')} title={who}>
          <span className="avatar blue">
            {cloud || ad ? initials(who) : 'ST'}
            <i />
          </span>
          <span className="grow cut">
            <strong>{who}</strong>
            <small>{cloud?.email || ad?.domain || 'Demokonto'}</small>
          </span>
          {!collapsed && <ChevronDown size={15} />}
        </button>
      </aside>
    </>
  )
}

function Top() {
  const { page, setMenu, collapsed, setCollapsed, setOverlay, services, simulated, mode } = useDesk()
  return (
    <header className="top">
      <button className="iconbtn mobile" aria-label="Öppna meny" onClick={() => setMenu(true)}>
        <Menu size={23} />
      </button>
      <button
        className="iconbtn desktop"
        aria-label={collapsed ? 'Visa sidomeny' : 'Fäll ihop sidomeny'}
        onClick={() => setCollapsed(!collapsed)}
      >
        <PanelLeft size={20} />
      </button>
      <i className="divider" />
      <h1>
        {pages[page][0]}
        <small>{simulated ? 'Demoläge' : mode}</small>
      </h1>
      <div className="grow" />
      {page !== 'home' && (
        <button
          className="iconbtn"
          aria-label="Sök överallt"
          title="Sök överallt (Ctrl+K)"
          onClick={() => setOverlay({ type: 'search' })}
        >
          <Search size={20} />
        </button>
      )}
      <button
        className={'mode ' + (!simulated ? 'connected' : '')}
        onClick={() => setOverlay({ type: 'connection' })}
      >
        {simulated ? 'Demoläge' : mode}
      </button>
      <button
        className="iconbtn bell"
        aria-label="Aviseringar"
        onClick={() => setOverlay({ type: 'alerts' })}
      >
        <Bell size={20} />
        {services?.some(isIssue) && <i />}
      </button>
      <i className="divider end" />
      <button className="btn primary connect" onClick={() => setOverlay({ type: 'connection' })}>
        {simulated ? <Plus size={18} /> : <Link2 size={17} />}
        {simulated ? 'Anslut domän' : 'Anslutning'}
      </button>
    </header>
  )
}

function Content() {
  const { page, tool, go, notify } = useDesk()
  switch (page) {
    case 'users':
    case 'groups':
    case 'devices':
      return <Directory key={page} kind={page} />
    case 'services':
    case 'licenses':
      return <Overview key={page} kind={page} />
    case 'tools':
      return <Toolbox tool={tool} onSelect={(id) => go('tools', id)} notify={notify} />
    case 'portals':
      return <PortalList />
    case 'guides':
      return <Guides />
    case 'remote':
      return <Remote />
    case 'settings':
      return <Settings />
    default:
      return <Dashboard />
  }
}

export default function App() {
  const desk = useController()
  return (
    <Context.Provider value={desk}>
      <div className={'app' + (desk.collapsed ? ' collapsed' : '')}>
        <Navigation />
        <div className="main">
          <Top />
          <main>
            <Content />
          </main>
          {desk.page !== 'home' && (
            <footer>
              <Cloud size={14} />
              {desk.organization} · {desk.mode}
              {desk.simulated ? ' · Fiktiva uppgifter' : ''}
            </footer>
          )}
        </div>
        {desk.overlay && <Dialogs key={desk.overlay.type} />}
        {desk.toast && !desk.overlay && (
          <div className="toast" role="status">
            {desk.toast}
          </div>
        )}
      </div>
    </Context.Provider>
  )
}
