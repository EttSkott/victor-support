import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ConsentRequired, connect, redirectUri, scopes } from './microsoft'
import type { Module } from './model'

const msal = vi.hoisted(() => ({
  configure: vi.fn(),
  initialize: vi.fn(),
  loginPopup: vi.fn(),
  acquireTokenSilent: vi.fn(),
  acquireTokenPopup: vi.fn(),
  clearCache: vi.fn(),
  InteractionRequiredAuthError: class extends Error {},
}))
vi.mock('@azure/msal-browser', () => ({
  InteractionRequiredAuthError: msal.InteractionRequiredAuthError,
  PublicClientApplication: class {
    constructor(options: unknown) {
      msal.configure(options)
    }
    initialize = msal.initialize
    loginPopup = msal.loginPopup
    acquireTokenSilent = msal.acquireTokenSilent
    acquireTokenPopup = msal.acquireTokenPopup
    clearCache = msal.clearCache
  },
}))

const tenantId = '12345678-1000-4000-8000-0123456789ab'
const clientId = 'abcde001-0000-4000-8000-0123456789ab'
const config = { domain: tenantId, clientId }
const account = { homeAccountId: 'home', localAccountId: 'local', tenantId, username: 'test@example.org' }
const auth = { account, tenantId, accessToken: 'mock', scopes: ['User.Read'] }
const api = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubGlobal('window', {
    isSecureContext: true,
    location: { href: 'https://example.org/app/?query=1#groups' },
  })
  vi.stubGlobal('fetch', api)
  msal.loginPopup.mockResolvedValue(auth)
  msal.acquireTokenSilent.mockResolvedValue(auth)
  msal.acquireTokenPopup.mockResolvedValue(auth)
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('Microsoft-inloggning', () => {
  it('uses the project path, the registered client and a memory-only token cache', async () => {
    api.mockResolvedValueOnce(Response.json({ issuer: `https://login.microsoftonline.com/${tenantId}/v2.0` }))
    const session = await connect({ domain: ' Example.org ', clientId })
    expect(session.tenantId).toBe(tenantId)
    expect(redirectUri()).toBe('https://example.org/app/redirect.html')
    expect(msal.configure).toHaveBeenCalledWith(
      expect.objectContaining({
        auth: {
          authority: 'https://login.microsoftonline.com/example.org',
          clientId,
          redirectUri: redirectUri(),
        },
        cache: { cacheLocation: 'memoryStorage' },
      }),
    )
    expect(msal.loginPopup).toHaveBeenCalledWith({ scopes: ['User.Read'], prompt: 'select_account' })
    expect(api.mock.calls[0]?.[0]).toBe(
      'https://login.microsoftonline.com/example.org/v2.0/.well-known/openid-configuration',
    )
    expect(api.mock.calls[0]?.[1]?.headers).toBeUndefined()
    expect(session).not.toHaveProperty('accessToken')
  })

  it.each([
    '',
    'common',
    'consumers',
    'organizations',
    'ex.org/path',
    '../ex.org',
    'a@ex.org',
    'https://ex.org',
    '127.0.0.1',
  ])('rejects invalid tenant %s before attempting authentication', async (domain) => {
    await expect(connect({ domain, clientId })).rejects.toThrow('domän')
    expect(msal.loginPopup).not.toHaveBeenCalled()
  })

  it('rejects invalid clients and unsecured pages', async () => {
    await expect(connect({ ...config, clientId: 'invalid' })).rejects.toThrow('klient-ID')
    vi.stubGlobal('window', { isSecureContext: false })
    await expect(connect(config)).rejects.toThrow('HTTPS')
    expect(msal.loginPopup).not.toHaveBeenCalled()
  })

  it('rejects a tenant different from the one requested by domain or ID', async () => {
    api.mockResolvedValueOnce(Response.json({ issuer: `https://login.microsoftonline.com/${clientId}/v2.0` }))
    await expect(connect({ domain: 'example.org', clientId })).rejects.toThrow('organisationen')
    await expect(connect({ domain: clientId, clientId })).rejects.toThrow('organisationen')
    expect(msal.clearCache).toHaveBeenCalledTimes(2)
    expect(api).toHaveBeenCalledTimes(1)
  })

  it('requires explicit interaction and rejects a different signed-in user', async () => {
    const session = await connect(config)
    msal.acquireTokenSilent.mockRejectedValueOnce(new msal.InteractionRequiredAuthError())
    await expect(session.search('users', 'Test')).rejects.toBeInstanceOf(ConsentRequired)
    expect(msal.acquireTokenPopup).not.toHaveBeenCalled()
    msal.acquireTokenPopup.mockResolvedValueOnce({
      ...auth,
      account: { ...account, localAccountId: 'other' },
    })
    await expect(session.search('users', 'Test', true)).rejects.toThrow('konto')
    expect(msal.acquireTokenPopup).toHaveBeenCalledWith(
      expect.objectContaining({ scopes: [scopes.users], account }),
    )
    expect(api).not.toHaveBeenCalled()
  })

  it('discards an authorization that completes after local logout', async () => {
    const session = await connect(config)
    const pending = session.search('users', 'Test')
    await session.logout()
    await expect(pending).rejects.toThrow('avslutats')
    await expect(session.search('groups', 'Test')).rejects.toThrow('avslutats')
    expect(msal.clearCache).toHaveBeenCalled()
    expect(api).not.toHaveBeenCalled()
  })
})

describe('Microsoft Graph', () => {
  it('skips blank directory queries without requesting tokens or sending requests', async () => {
    const session = await connect(config)
    expect(await session.search('users', '   ', true)).toEqual([])
    expect(msal.acquireTokenPopup).not.toHaveBeenCalled()
    expect(api).not.toHaveBeenCalled()
  })

  it('preserves disabled states, license IDs, UPNs and Entra sync metadata', async () => {
    const session = await connect(config)
    const date = '2026-01-03T11:00:00Z'
    api.mockResolvedValueOnce(
      Response.json({
        value: [
          {
            id: 'a',
            displayName: 'Test',
            userPrincipalName: 'a@example.org',
            accountEnabled: false,
            assignedLicenses: [{ skuId: 'sku' }],
            onPremisesSyncEnabled: true,
            onPremisesLastSyncDateTime: date,
            lastPasswordChangeDateTime: date,
          },
          { id: 'b' },
        ],
      }),
    )
    const users = await session.search('users', 'Test')
    expect(users).toHaveLength(2)
    expect(users[0]).toMatchObject({
      enabled: false,
      email: 'a@example.org',
      upn: 'a@example.org',
      licenseIds: ['sku'],
      source: 'cloud',
      lastSynced: date,
      passwordSet: date,
      onPremisesSyncEnabled: true,
    })
    expect(users[1]).toMatchObject({ enabled: null, onPremisesSyncEnabled: null })
    const select = new URL(String(api.mock.calls[0]?.[0])).searchParams.get('$select')
    expect(select).toContain('onPremisesLastSyncDateTime')
    expect(select).toContain('lastPasswordChangeDateTime')
  })

  it.each([
    ['users', ['displayName', 'mail', 'userPrincipalName']],
    ['groups', ['displayName', 'mail']],
    ['devices', ['deviceName']],
  ] as const)(
    'escapes the %s prefix as a literal, caps results and ignores continuation links',
    async (key, fields) => {
      const session = await connect(config)
      api.mockResolvedValueOnce(
        Response.json({
          value: Array.from({ length: 60 }, (_, i) => ({ id: String(i) })),
          '@odata.nextLink': 'https://graph.microsoft.com/v1.0/users?$skiptoken=opaque',
        }),
      )
      const results = await session.search(key, "  Å'B +x#&$top=999  ")
      expect(results).toHaveLength(50)
      expect(results[49]?.id).toBe('49')
      expect(api).toHaveBeenCalledTimes(1)
      const params = new URL(String(api.mock.calls[0]?.[0])).searchParams
      expect(params.getAll('$top')).toEqual(['50'])
      expect(params.get('$filter')).toBe(
        fields.map((field) => `startswith(${field},'Å''B +x#&$top=999')`).join(' or '),
      )
    },
  )

  it('follows valid continuation links for service overviews', async () => {
    const session = await connect(config)
    const next =
      'https://graph.microsoft.com/v1.0/admin/serviceAnnouncement/healthOverviews?$skiptoken=opaque%2Fvalue'
    api
      .mockResolvedValueOnce(
        Response.json({
          value: [{ id: 'a' }],
          '@odata.nextLink': next,
        }),
      )
      .mockResolvedValueOnce(Response.json({ value: [{ id: 'b' }] }))
    expect(await session.load('services')).toHaveLength(2)
    expect(api.mock.calls[1]?.[0]).toBe(next)
    for (const [, init] of api.mock.calls) {
      expect(init).toMatchObject({ method: 'GET', cache: 'no-store', credentials: 'omit', redirect: 'error' })
      expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer mock')
    }
  })

  it.each([
    'https://example.org/v1.0/users',
    'https://graph.microsoft.com/v1.0/groups',
    'https://graph.microsoft.com@other.example.org/v1.0/users',
    'invalid',
  ])('does not send credentials to an unexpected next page %s', async (next) => {
    const session = await connect(config)
    api.mockResolvedValueOnce(Response.json({ value: [], '@odata.nextLink': next }))
    await expect(session.load('services')).rejects.toThrow('sidlänk')
    expect(api).toHaveBeenCalledTimes(1)
  })

  it('loads direct user members with basic profiles and advanced query parameters', async () => {
    const session = await connect(config)
    await expect(session.members('../users')).rejects.toThrow('grupp-ID')
    api.mockResolvedValueOnce(
      Response.json({
        value: Array.from({ length: 51 }, (_, n) => ({ id: String(n), displayName: 'Test' })),
        '@odata.nextLink': 'https://example.org/another-page',
      }),
    )
    const members = await session.members(clientId)
    expect(members[0]?.name).toBe('Test')
    expect(members).toHaveLength(50)
    expect(new URL(String(api.mock.calls[0]?.[0])).searchParams.get('$top')).toBe('50')
    expect(msal.acquireTokenSilent).toHaveBeenCalledWith(
      expect.objectContaining({
        scopes: [scopes.groups, 'User.ReadBasic.All'],
      }),
    )
    expect(api.mock.calls[0]?.[0]).toContain('/members/microsoft.graph.user?$count=true')
    expect(new Headers(api.mock.calls[0]?.[1]?.headers).get('ConsistencyLevel')).toBe('eventual')
  })

  it.each([
    ['devices', { deviceName: 'PC', userPrincipalName: 'a' }, { name: 'PC', user: 'a', source: 'cloud' }],
    [
      'groups',
      {
        groupTypes: ['Unified'],
        securityEnabled: true,
        onPremisesSyncEnabled: false,
        onPremisesLastSyncDateTime: '2026-01-01T10:00:00Z',
      },
      {
        type: 'Microsoft 365',
        source: 'cloud',
        onPremisesSyncEnabled: false,
        lastSynced: '2026-01-01T10:00:00Z',
      },
    ],
    [
      'licenses',
      { skuPartNumber: 'SPB', skuId: 'sku', prepaidUnits: { enabled: 8 }, consumedUnits: 5 },
      { id: 'sku', name: 'Microsoft 365 Business Premium', total: 8, used: 5 },
    ],
    [
      'services',
      { service: 'Teams', status: 'serviceDegradation' },
      { name: 'Teams', status: 'serviceDegradation' },
    ],
  ] as const)('maps %s with only the requested module permission', async (key: Module, row, expected) => {
    const session = await connect(config)
    api.mockResolvedValueOnce(Response.json({ value: [row] }))
    const rows =
      key === 'services' || key === 'licenses' ? await session.load(key) : await session.search(key, 'Test')
    expect(msal.acquireTokenSilent).toHaveBeenCalledWith(expect.objectContaining({ scopes: [scopes[key]] }))
    expect(rows[0]).toMatchObject(expected)
  })

  it('explains access denials and throttling without exposing provider error details', async () => {
    const session = await connect(config)
    api.mockResolvedValueOnce(new Response('provider details', { status: 403 }))
    await expect(session.search('devices', 'Test')).rejects.toThrow(/administratör.*Intune/)
    api.mockResolvedValueOnce(new Response(null, { status: 429, headers: { 'Retry-After': '8' } }))
    await expect(session.search('users', 'Test')).rejects.toThrow('8 sekunder')
  })
})
