import type { Data, DirectoryModule, User } from './model'

// Only the Windows companion serves both UI and API under this exact origin.
export function readLaunchKey() {
  if (location.origin !== 'http://localhost:47321') return ''
  const key = /^#victor=([a-f0-9]{64})$/.exec(location.hash)?.[1]
  if (key) history.replaceState(null, '', location.pathname)
  return key || ''
}

export async function connectLocal(key: string) {
  if (!key || location.origin !== 'http://localhost:47321') {
    throw new Error('Öppna Victor via Windows-paketet på en domänansluten dator.')
  }
  const controller = new AbortController()
  async function get<T>(path: string): Promise<T> {
    const response = await fetch('/api/' + path, {
      method: 'GET',
      mode: 'same-origin',
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
      headers: { 'X-Victor-Client': '1', Authorization: 'Bearer ' + key },
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30000)]),
    }).catch(() => {
      throw new Error(
        'Ingen kontakt med Windows-komponenten. Kontrollera att den körs och att du når domänen.',
      )
    })
    const body = await response.json().catch(() => null)
    if (!response.ok || !body) throw new Error(body?.error || 'Öppna en ny flik från Windows-komponenten.')
    return body
  }
  const account = await get<{ domain: string; name: string }>('session')
  return {
    ...account,
    logout: () => controller.abort(),
    async search<K extends DirectoryModule>(kind: K, value: string): Promise<Data[K]> {
      const q = value.trim()
      if (q.length < 2 || q.length > 80) throw new Error('Ange mellan 2 och 80 tecken.')
      const rows = await get<Data[K]>(kind + '?q=' + encodeURIComponent(q))
      return rows.map((row) => ({ ...row, source: 'ad' })) as Data[K]
    },
    async members(id: string): Promise<User[]> {
      if (!/^[a-f\d-]{36}$/i.test(id)) throw new Error('Grupp-ID är ogiltigt.')
      return (await get<User[]>('groups/' + id + '/members')).map((row) => ({ ...row, source: 'ad' }))
    },
  }
}
export type LocalSession = Awaited<ReturnType<typeof connectLocal>>
