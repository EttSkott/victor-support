import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { demo, demoMembers } from './demo'
import { connectLocal, readLaunchKey, type LocalSession } from './local'
import { connect, ConsentRequired } from './microsoft'
import type { Connection, Data, DirectoryModule, Module, Session, User } from './model'
import { defaultShortcuts, guides, matches, pages, shortcuts, type Item, type Page } from './catalog'
import { tools } from './Toolbox'

export type Entry = { kind: Module; item: Item }
export type HistoryEntry = Entry & { when: number }
export type Overlay =
  | { type: 'connection' | 'customize' | 'history' | 'alerts' | 'help' }
  | { type: 'search'; term?: string }
  | { type: 'detail'; entry: Entry }
  | { type: 'guide'; id: string; user?: User }
export const directory: DirectoryModule[] = ['users', 'groups', 'devices']
export const windowsUrl =
  'https://github.com/EttSkott/victor-support/releases/latest/download/Victor-Windows.zip'
export const repo = 'https://github.com/EttSkott/victor-support'
// Optional public application ID for IT-managed builds. Never take it from a URL.
export const clientPreset = import.meta.env.VITE_ENTRA_CLIENT_ID?.trim() || ''
export const keyFor = (e: Entry) => [e.kind, e.item.source, e.item.id].join('/')

function storage(key: string) {
  try {
    return localStorage.getItem('victor.' + key)
  } catch {
    return null
  }
}
function save(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem('victor.' + key)
    else localStorage.setItem('victor.' + key, value)
    return true
  } catch {
    return false
  }
}
function loadShortcuts() {
  try {
    const list: unknown = JSON.parse(storage('shortcuts') || 'null')
    if (
      Array.isArray(list) &&
      list.length > 0 &&
      list.length <= 6 &&
      list.every((id) => shortcuts.some((s) => s.id === id))
    )
      return [...new Set<string>(list)]
  } catch {
    /* settings are optional */
  }
  return defaultShortcuts
}
function getConfig(): Connection {
  try {
    const config = JSON.parse(storage('connection') || '{}')
    if (typeof config.domain === 'string' && typeof config.clientId === 'string') return config
  } catch {
    /* ignore invalid browser settings */
  }
  return { domain: '', clientId: '' }
}
const seed: Data = {
  ...demo,
  users: demo.users.map((u, i) => ({
    ...u,
    upn: u.email,
    onPremisesSyncEnabled: i % 3 === 0,
    lastSynced: i % 3 === 0 ? new Date(Date.now() - 900000).toISOString() : '',
  })),
}
const adUser: User = {
  ...seed.users[0],
  source: 'ad',
  id: 'local-1',
  upn: seed.users[0].email,
  licenseIds: [],
  locked: false,
  distinguishedName: 'CN=Elsa Lindberg,OU=Marknad,DC=nordvik,DC=example',
  passwordSet: new Date(Date.now() - 86400 * 12 * 1000).toISOString(),
  lastLogon: new Date(Date.now() - 1200000).toISOString(),
}
seed.users.push(adUser)
const demoRecent: HistoryEntry[] = [
  { kind: 'users', item: seed.users[0], when: Date.now() - 120000 },
  { kind: 'devices', item: seed.devices[1], when: Date.now() - 480000 },
  { kind: 'groups', item: seed.groups[1], when: Date.now() - 900000 },
  { kind: 'users', item: seed.users[2], when: Date.now() - 1920000 },
  { kind: 'devices', item: seed.devices[2], when: Date.now() - 3120000 },
]
const launchKey = readLaunchKey()
type Connected = { cloud?: Session; ad?: LocalSession; domain?: string }

export function useController() {
  const [connection, setConnection] = useState<Connected>({})
  const [config, setConfig] = useState(getConfig)
  const [page, setPage] = useState<Page>('home')
  const [tool, setTool] = useState<string | null>(null)
  const [overlay, setOverlay] = useState<Overlay | null>(launchKey ? { type: 'connection' } : null)
  const [history, setHistory] = useState<HistoryEntry[]>(demoRecent)
  const [chosen, setChosen] = useState(loadShortcuts)
  const [toast, setToast] = useState('')
  const [menu, setMenu] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [services, setServices] = useState<Data['services'] | null>(demo.services)
  const [licenses, setLicenses] = useState<Data['licenses'] | null>(demo.licenses)
  const [problems, setProblems] = useState<Partial<Record<Module, Error>>>({})
  const [loading, setLoading] = useState<Partial<Record<Module, boolean>>>({})
  const [updated, setUpdated] = useState<number>(Date.now())
  const { cloud, ad } = connection
  const simulated = !ad && !cloud
  const canCloud = simulated || !!cloud
  const organization = connection.domain || ad?.domain || 'Nordvik AB'
  const mode = simulated ? 'Demomiljö' : ad && cloud ? 'Hybrid' : ad ? 'Lokal AD' : 'Microsoft 365'
  const active = useRef<Connected>(connection)
  const timer = useRef<number>(0)
  const notify = useCallback((message: string) => {
    setToast(message)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(''), 3200)
  }, [])
  const copy = async (s: string) => {
    try {
      await navigator.clipboard.writeText(s)
      notify('Kopierat till urklipp')
    } catch {
      notify('Markera och kopiera texten manuellt.')
    }
  }
  const go = useCallback((next: Page, id?: string | null) => {
    setPage(next)
    setMenu(false)
    setOverlay(null)
    setTool(id || null)
    window.scrollTo(0, 0)
  }, [])
  function open(entry: Entry) {
    setOverlay({ type: 'detail', entry })
    setHistory((old) =>
      [{ ...entry, when: Date.now() }, ...old.filter((r) => keyFor(r) !== keyFor(entry))].slice(0, 30),
    )
  }
  function action(id: string) {
    if (guides.some((g) => g.id === id)) setOverlay({ type: 'guide', id })
    else if (tools.some((t) => t.id === id)) go('tools', id)
    else if (Object.hasOwn(pages, id)) go(id as Page)
  }
  function customize(value: string[]) {
    setChosen(value)
    const ok = save('shortcuts', JSON.stringify(value))
    notify(ok ? 'Genvägarna har sparats' : 'Genvägarna gäller bara i den här fliken.')
    setOverlay(null)
  }

  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (!busy && !overlay) {
          setMenu(false)
          setOverlay({ type: 'search' })
        }
      }
      if (e.key === 'Escape') setMenu(false)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [busy, overlay])

  async function refresh(kind: 'services' | 'licenses', interactive = false) {
    if (!cloud) {
      if (simulated) {
        setUpdated(Date.now())
        notify('Demodata visas')
      }
      return
    }
    setLoading((old) => ({ ...old, [kind]: true }))
    setProblems((old) => ({ ...old, [kind]: undefined }))
    try {
      const rows = await cloud.load(kind, interactive)
      if (active.current.cloud !== cloud) return
      if (kind === 'services') {
        setServices(rows as Data['services'])
        setUpdated(Date.now())
      } else setLicenses(rows as Data['licenses'])
    } catch (e) {
      if (active.current.cloud === cloud) {
        if (kind === 'services') setServices(null)
        else setLicenses(null)
        setProblems((old) => ({ ...old, [kind]: e as Error }))
      }
    } finally {
      if (active.current.cloud === cloud) setLoading((old) => ({ ...old, [kind]: false }))
    }
  }
  useEffect(() => {
    if (cloud) void refresh('services')
  }, [cloud])
  useEffect(() => {
    if (cloud && page === 'licenses' && !licenses && !loading.licenses) void refresh('licenses')
  }, [cloud, page])
  function switchTo(next: Connected) {
    active.current = next
    setConnection(next)
    setHistory([])
    setServices(next.cloud || next.ad ? null : demo.services)
    setLicenses(next.cloud || next.ad ? null : demo.licenses)
    setProblems({})
    setLoading({})
    setUpdated(Date.now())
    go('home')
  }
  async function signIn(mode: 'cloud' | 'ad' | 'hybrid', value: Connection, remember: boolean) {
    setBusy(true)
    let local: LocalSession | undefined
    try {
      if (mode !== 'cloud') local = await connectLocal(launchKey)
      const session = mode !== 'ad' ? await connect(value) : undefined
      if (session && !save('connection', remember ? JSON.stringify(value) : null))
        notify('Inställningen kunde inte sparas.')
      if (session) setConfig(remember ? value : { domain: '', clientId: '' })
      switchTo({ cloud: session, ad: local, domain: session ? value.domain.trim().toLowerCase() : undefined })
    } catch (error) {
      local?.logout()
      throw error
    } finally {
      setBusy(false)
    }
  }
  async function disconnect() {
    ad?.logout()
    switchTo({})
    await cloud?.logout().catch(() => notify('Stäng fliken för att avsluta sessionen helt.'))
  }
  function forget() {
    const ok = save('connection', null)
    setConfig({ domain: '', clientId: '' })
    notify(ok ? 'Sparad anslutning borttagen' : 'Rensa webbplatsdata i din webbläsare.')
  }
  async function members(group: Item, interactive = false) {
    if (simulated) return seed.users.filter((u) => demoMembers[group.id]?.includes(u.id))
    if (group.source === 'ad' && ad) return ad.members(group.id)
    if (group.source !== 'ad' && cloud) return cloud.members(group.id, interactive)
    throw new Error('Anslut till katalogen först.')
  }
  async function counterpart(user: User, interactive = false) {
    const upn = user.upn?.trim().toLowerCase()
    if (!upn || upn.length > 80) throw new Error('En jämförelse kräver ett UPN på högst 80 tecken.')
    const local = user.source === 'ad'
    const candidates = simulated
      ? seed.users
      : local
        ? await cloud?.search('users', upn, interactive)
        : await ad?.search('users', upn)
    const matches = candidates?.filter((u) => (u.source === 'ad') !== local && u.upn?.toLowerCase() === upn)
    if (matches?.length !== 1)
      throw new Error('Ingen entydig träff med samma UPN. Kontrollera kontona separat i respektive katalog.')
    return matches[0]
  }
  return {
    ad,
    cloud,
    organization,
    mode,
    simulated,
    canCloud,
    localReady: !!launchKey,
    busy,
    signIn,
    config,
    disconnect,
    forget,
    services,
    licenses,
    problems,
    loading,
    updated,
    refresh,
    members,
    counterpart,
    page,
    go,
    tool,
    menu,
    setMenu,
    collapsed,
    setCollapsed,
    setOverlay,
    overlay,
    history,
    clearHistory: () => setHistory([]),
    open,
    action,
    chosen,
    customize,
    notify,
    toast,
    copy,
  }
}
export const Context = createContext<ReturnType<typeof useController> | null>(null)
export function useDesk() {
  return useContext(Context)!
}

export function useDirectory(query: string, only?: DirectoryModule) {
  const { cloud, ad, simulated } = useDesk()
  type Section = {
    entries: Entry[]
    failure?: Error
    pending?: boolean
    kind: DirectoryModule
    source: 'ad' | 'cloud'
  }
  const [rows, setRows] = useState<Record<string, Section>>({})
  const seq = useRef(0)
  const q = query.trim()
  const kinds = only ? [only] : directory
  async function request(
    kind: DirectoryModule,
    source: 'ad' | 'cloud',
    version: number,
    interactive = false,
  ) {
    const id = kind + source
    const put = (partial: Partial<Section>) => {
      if (version === seq.current)
        setRows((old) => ({ ...old, [id]: { entries: [], source, kind, ...partial } }))
    }
    put({ pending: true })
    try {
      const data = source === 'cloud' ? await cloud!.search(kind, q, interactive) : await ad!.search(kind, q)
      put({ entries: data.map((item) => ({ kind, item })) })
    } catch (e) {
      put({ failure: e as Error })
    }
  }
  useEffect(() => {
    const version = ++seq.current
    setRows({})
    if (simulated || q.length < 2) return
    const timer = setTimeout(() => {
      for (const kind of kinds) {
        if (ad) void request(kind, 'ad', version)
        if (cloud) void request(kind, 'cloud', version)
      }
    }, 400)
    return () => {
      clearTimeout(timer)
      seq.current++
    }
  }, [q, only, cloud, ad])
  if (simulated)
    return {
      entries: kinds.flatMap((kind) =>
        (seed[kind] as Item[]).filter((item) => matches(item, q)).map((item) => ({ kind, item })),
      ),
      pending: false,
      issues: [],
      limited: false,
    }
  const sections = Object.values(rows)
  return {
    entries: sections.flatMap((row) => row.entries),
    pending: q.length >= 2 && (!sections.length || sections.some((row) => row.pending)),
    issues: sections
      .filter((row) => row.failure)
      .map((row) => ({
        source: row.source,
        kind: row.kind,
        error: row.failure!,
        consent: row.failure instanceof ConsentRequired,
        retry: () => request(row.kind, row.source, seq.current, row.failure instanceof ConsentRequired),
      })),
    limited: sections.some((row) => row.entries.length === 50),
  }
}
