import type { AuthenticationResult } from '@azure/msal-browser'
import type { Connection, Data, DirectoryModule, Module, OverviewModule, Session, User } from './model'

export type { Session } from './model'

const login = 'https://login.microsoftonline.com'
const graph = 'https://graph.microsoft.com/v1.0/'
const guid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
const dns = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/

export const scopes: Record<Module, string> = {
  users: 'User.Read.All',
  groups: 'GroupMember.Read.All',
  devices: 'DeviceManagementManagedDevices.Read.All',
  licenses: 'LicenseAssignment.Read.All',
  services: 'ServiceHealth.Read.All',
}

export function redirectUri() {
  return new URL('redirect.html', window.location.href).href
}

export class ConsentRequired extends Error {
  constructor(requested: string[]) {
    super(
      `Bekräfta åtkomst till ${requested.join(' och ')} hos Microsoft. En administratör kan behöva godkänna behörigheten i Entra.`,
    )
  }
}

function authError(error: unknown) {
  const info = error as { errorCode?: string; errorMessage?: string; message?: string }
  const code = info?.errorCode
  const details = info?.errorMessage || info?.message || ''
  if (code === 'user_cancelled') return new Error('Inloggningen avbröts.')
  if (code === 'interaction_in_progress')
    return new Error('Slutför den pågående Microsoft-inloggningen först.')
  if (code === 'popup_window_error' || code === 'empty_window_error') {
    return new Error('Tillåt popupfönster för den här sidan och försök igen.')
  }
  if (code === 'access_denied' || /AADSTS(65001|65004|90094)/.test(details)) {
    return new Error(
      'Åtkomst nekad. Be en administratör granska appens delegerade behörigheter och samtycke i Entra.',
    )
  }
  if (code === 'monitor_popup_timeout' || /AADSTS(50011|9002326)/.test(details)) {
    return new Error(`Kontrollera att appen använder plattformen SPA och har returadressen ${redirectUri()}`)
  }
  return new Error(
    'Kunde inte logga in hos Microsoft. Kontrollera domänen, klient-ID och appregistreringen i Entra.',
  )
}

type Row = Record<string, unknown>
const text = (value: unknown) => (typeof value === 'string' ? value : '')
const number = (value: unknown) => (typeof value === 'number' ? value : 0)
const isRow = (value: unknown): value is Row =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

// A domain can have many aliases. Bind the session to its immutable tenant ID.
async function checkTenant(domain: string, result: AuthenticationResult) {
  const tenant = result.tenantId.toLowerCase()
  if (!guid.test(tenant) || tenant !== result.account.tenantId.toLowerCase()) return false
  if (guid.test(domain)) return tenant === domain
  const discovery = await fetch(`${login}/${domain}/v2.0/.well-known/openid-configuration`, {
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  })
  if (!discovery.ok) return false
  const metadata: unknown = await discovery.json()
  return isRow(metadata) && text(metadata.issuer).toLowerCase() === `${login}/${tenant}/v2.0`
}

function graphError(response: Response, requested: string[]) {
  if (response.status === 401) return new ConsentRequired(requested)
  if (response.status === 403) {
    const hint = requested.includes(scopes.devices)
      ? ' Kontrollera även Intune-licensen och din Intune-roll.'
      : ''
    return new Error(
      `Microsoft nekade läsning. Be en administratör kontrollera din roll och samtycket till ${requested.join(' och ')}.${hint}`,
    )
  }
  if (response.status === 429) {
    const seconds = Number(response.headers.get('Retry-After'))
    return new Error(
      `Microsoft begränsar antalet anrop. Försök igen ${seconds > 0 ? 'om ' + seconds + ' sekunder' : 'om en stund'}.`,
    )
  }
  return new Error(
    `Microsoft Graph kunde inte hämta uppgifterna (HTTP ${response.status}). Försök igen senare.`,
  )
}

const searchLimit = 50
type Read = <T>(
  path: string,
  transform: (row: Row) => T,
  options?: { advanced?: boolean; directory?: boolean },
) => Promise<T[]>

function graphReader(token: string, requested: string[], session: AbortSignal): Read {
  return async (path, transform, options) => {
    const rows = []
    const seen = new Set<string>()
    const initial = new URL(graph + path + (options?.directory ? `&$top=${searchLimit}` : ''))
    const headers = new Headers({ Authorization: 'Bearer ' + token })
    if (options?.advanced) headers.set('ConsistencyLevel', 'eventual')
    let url = initial
    while (true) {
      if (session.aborted) throw new Error('Anslutningen har avslutats.')
      // Only a continuation of this same collection may receive the token.
      if (
        url.origin !== initial.origin ||
        url.pathname !== initial.pathname ||
        url.username ||
        url.password ||
        url.hash ||
        seen.has(url.href)
      ) {
        throw new Error('Microsoft Graph returnerade en ogiltig sidlänk.')
      }
      seen.add(url.href)
      const response = await fetch(url.href, {
        method: 'GET',
        headers,
        cache: 'no-store',
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        signal: AbortSignal.any([session, AbortSignal.timeout(30000)]),
      }).catch(() => {
        throw new Error('Kunde inte nå Microsoft Graph. Kontrollera nätverksanslutningen och försök igen.')
      })
      if (!response.ok) throw graphError(response, requested)
      const page: unknown = await response.json().catch(() => null)
      if (!isRow(page) || !Array.isArray(page.value) || !page.value.every(isRow)) {
        throw new Error('Oväntat svar från Microsoft Graph. Försök igen.')
      }
      if (session.aborted) throw new Error('Anslutningen har avslutats.')
      // Directory reads stop on the first page, even if a provider ignores $top.
      if (options?.directory) return page.value.slice(0, searchLimit).map(transform)
      for (const row of page.value) rows.push(transform(row))
      const next = page['@odata.nextLink']
      if (next == null) return rows
      if (!URL.canParse(text(next))) throw new Error('Microsoft Graph returnerade en ogiltig sidlänk.')
      url = new URL(text(next))
    }
  }
}

function syncState(row: Row) {
  return {
    onPremisesSyncEnabled: typeof row.onPremisesSyncEnabled === 'boolean' ? row.onPremisesSyncEnabled : null,
    lastSynced: text(row.onPremisesLastSyncDateTime),
  }
}

function toUser(row: Row): User {
  const upn = text(row.userPrincipalName)
  const email = text(row.mail) || upn
  return {
    source: 'cloud',
    ...syncState(row),
    passwordSet: text(row.lastPasswordChangeDateTime),
    id: text(row.id),
    name: text(row.displayName) || email || text(row.id),
    upn,
    email,
    enabled: typeof row.accountEnabled === 'boolean' ? row.accountEnabled : null,
    department: text(row.department),
    jobTitle: text(row.jobTitle),
    phone: (Array.isArray(row.businessPhones) && text(row.businessPhones[0])) || text(row.mobilePhone),
    licenseIds: Array.isArray(row.assignedLicenses)
      ? row.assignedLicenses
          .filter(isRow)
          .map((license) => text(license.skuId))
          .filter(Boolean)
      : [],
  }
}

// Display the original SKU for products outside this small convenience table.
const products = new Map(
  Object.entries({
    SPB: 'Microsoft 365 Business Premium',
    O365_BUSINESS_ESSENTIALS: 'Microsoft 365 Business Basic',
    O365_BUSINESS_PREMIUM: 'Microsoft 365 Business Standard',
    SPE_E3: 'Microsoft 365 E3',
    SPE_E5: 'Microsoft 365 E5',
    ENTERPRISEPACK: 'Office 365 E3',
    ENTERPRISEPREMIUM: 'Office 365 E5',
    POWER_BI_PRO: 'Power BI Pro',
    M365_TEAMS_PREMIUM: 'Microsoft Teams Premium',
    AAD_PREMIUM: 'Microsoft Entra ID P1',
    AAD_PREMIUM_P2: 'Microsoft Entra ID P2',
  }),
)

const basic = 'id,displayName,mail,userPrincipalName'
const sync = 'onPremisesSyncEnabled,onPremisesLastSyncDateTime'
const searchFields: Record<DirectoryModule, string[]> = {
  users: ['displayName', 'mail', 'userPrincipalName'],
  groups: ['displayName', 'mail'],
  devices: ['deviceName'],
}

function prefixQuery(key: DirectoryModule, query: string) {
  // Escape OData string literals before URL encoding. Field names are fixed.
  const literal = query.replaceAll("'", "''")
  const filter = searchFields[key].map((field) => `startswith(${field},'${literal}')`).join(' or ')
  const encoded = encodeURIComponent(filter).replaceAll("'", '%27')
  return `?$filter=${encoded}&$select=`
}

const searches: { [K in DirectoryModule]: (read: Read, query: string) => Promise<Data[K]> } = {
  users: (read, query) =>
    read(
      `users${query}${basic},department,jobTitle,businessPhones,mobilePhone,accountEnabled,assignedLicenses,lastPasswordChangeDateTime,${sync}`,
      toUser,
      { directory: true },
    ),
  groups: (read, query) =>
    read(
      `groups${query}id,displayName,mail,description,groupTypes,securityEnabled,mailEnabled,${sync}`,
      (group) => ({
        source: 'cloud',
        ...syncState(group),
        id: text(group.id),
        name: text(group.displayName),
        email: text(group.mail),
        description: text(group.description),
        type:
          Array.isArray(group.groupTypes) && group.groupTypes.includes('Unified')
            ? 'Microsoft 365'
            : group.securityEnabled
              ? group.mailEnabled
                ? 'E-postaktiverad säkerhet'
                : 'Säkerhet'
              : 'Distribution',
      }),
      { directory: true },
    ),
  devices: (read, query) =>
    read(
      `deviceManagement/managedDevices${query}id,deviceName,userPrincipalName,operatingSystem,osVersion,complianceState,lastSyncDateTime,serialNumber,model`,
      (device) => ({
        source: 'cloud',
        id: text(device.id),
        name: text(device.deviceName),
        user: text(device.userPrincipalName),
        os: text(device.operatingSystem),
        version: text(device.osVersion),
        compliance: text(device.complianceState),
        lastSync: text(device.lastSyncDateTime),
        serial: text(device.serialNumber),
        model: text(device.model),
      }),
      { directory: true },
    ),
}

const readers: { [K in OverviewModule]: (read: Read) => Promise<Data[K]> } = {
  licenses: (read) =>
    read('subscribedSkus?$select=skuId,skuPartNumber,prepaidUnits,consumedUnits', (license) => {
      const sku = text(license.skuPartNumber)
      return {
        id: text(license.skuId),
        name: products.get(sku) || sku,
        sku,
        used: number(license.consumedUnits),
        total: isRow(license.prepaidUnits) ? number(license.prepaidUnits.enabled) : 0,
      }
    }),
  services: (read) =>
    read('admin/serviceAnnouncement/healthOverviews?$select=id,service,status', (service) => ({
      id: text(service.id),
      name: text(service.service),
      status: text(service.status),
    })),
}

export async function connect(config: Connection): Promise<Session> {
  const domain = config.domain.trim().toLowerCase()
  const clientId = config.clientId.trim().toLowerCase()
  if (domain.length > 253 || (!guid.test(domain) && !dns.test(domain))) {
    throw new Error('Ange en verifierad domän, till exempel foretag.se, eller katalogens tenant-ID.')
  }
  if (!guid.test(clientId)) throw new Error('Ange appens klient-ID i GUID-format från Microsoft Entra.')
  if (!window.isSecureContext)
    throw new Error('Öppna supportverktyget via HTTPS eller localhost för att ansluta.')

  const { PublicClientApplication, InteractionRequiredAuthError } = await import('@azure/msal-browser')
  const app = new PublicClientApplication({
    auth: { clientId, authority: `${login}/${domain}`, redirectUri: redirectUri() },
    cache: { cacheLocation: 'memoryStorage' },
    system: { popupBridgeTimeout: 180000 },
  })
  let result: AuthenticationResult
  try {
    await app.initialize()
    result = await app.loginPopup({ scopes: ['User.Read'], prompt: 'select_account' })
  } catch (error) {
    throw authError(error)
  }
  if (!(await checkTenant(domain, result).catch(() => false))) {
    await app.clearCache()
    throw new Error(
      'Kunde inte verifiera organisationen hos Microsoft. Kontrollera domänen eller använd katalogens tenant-ID.',
    )
  }

  const { account, tenantId } = result
  const controller = new AbortController()
  const userRead = (auth: AuthenticationResult) =>
    auth.scopes.some((scope) => scope.toLowerCase() === scopes.users.toLowerCase())
  let canReadUsers = userRead(result)

  async function authorize(requested: string[], interactive = false) {
    if (controller.signal.aborted) throw new Error('Anslutningen har avslutats.')
    const request = { account, authority: `${login}/${tenantId}`, scopes: requested }
    let token: AuthenticationResult
    try {
      // A popup must only follow a deliberate action on the corresponding module.
      token = interactive ? await app.acquireTokenPopup(request) : await app.acquireTokenSilent(request)
    } catch (error) {
      if (!interactive && error instanceof InteractionRequiredAuthError) throw new ConsentRequired(requested)
      throw authError(error)
    }
    if (controller.signal.aborted) {
      await app.clearCache()
      throw new Error('Anslutningen har avslutats.')
    }
    if (
      !token.accessToken ||
      token.tenantId !== tenantId ||
      token.account.tenantId !== tenantId ||
      token.account.homeAccountId !== account.homeAccountId ||
      token.account.localAccountId !== account.localAccountId
    ) {
      throw new Error('Fel Microsoft-konto eller organisation. Välj samma konto som vid inloggningen.')
    }
    canReadUsers ||= userRead(token)
    return graphReader(token.accessToken, requested, controller.signal)
  }

  return {
    name: account.name || account.username,
    email: account.username,
    tenantId,
    async load(key, interactive) {
      return readers[key](await authorize([scopes[key]], interactive))
    },
    async search(key, q, interactive) {
      const query = q.trim()
      if (!query) return []
      return searches[key](await authorize([scopes[key]], interactive), prefixQuery(key, query))
    },
    async members(groupId, interactive) {
      if (!guid.test(groupId)) throw new Error('Ogiltigt grupp-ID.')
      const read = await authorize(
        [scopes.groups, canReadUsers ? scopes.users : 'User.ReadBasic.All'],
        interactive,
      )
      return read(`groups/${groupId}/members/microsoft.graph.user?$count=true&$select=${basic}`, toUser, {
        advanced: true,
        directory: true,
      })
    },
    async logout() {
      controller.abort()
      // Disconnect this tool only, preserving the technician's other Microsoft sessions.
      await app.clearCache()
    },
  }
}
