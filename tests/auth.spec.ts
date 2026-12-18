import { expect, test, type Page } from '@playwright/test'

// Exercise the real popup, MSAL cache, redirect page and app. Only the local
// preview receives network traffic. All identity and Graph responses are fixtures.
test.use({ serviceWorkers: 'block', viewport: { width: 1400, height: 900 } })

const tenant = '12345678-1000-4000-8000-0123456789ab'
const client = 'abcde001-0000-4000-8000-0123456789ab'
const login = 'https://login.microsoftonline.com'
const issuer = `${login}/${tenant}/v2.0`
const encode = (data: object) => Buffer.from(JSON.stringify(data)).toString('base64url')

async function signIn(page: Page, baseURL: string | undefined, deny = false) {
  if (!baseURL || !['localhost', '127.0.0.1'].includes(new URL(baseURL).hostname)) {
    throw new Error('These fixtures can only be used with a local preview.')
  }
  const origin = new URL(baseURL).origin
  const callback = new URL('redirect.html', baseURL).href
  const prompts: URLSearchParams[] = []
  const queries: URL[] = []
  const unexpected: string[] = []
  const headers = {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, content-type',
  }

  // Register at context level so the very first navigation of each popup is intercepted.
  await page.context().route('**/*', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin === origin) return route.continue()
    const reject = () => {
      unexpected.push(request.method() + ' ' + url.origin + url.pathname)
      return route.abort()
    }
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    if (url.origin === 'https://graph.microsoft.com') {
      if (request.method() !== 'GET' || request.headers().authorization !== 'Bearer fixture-access')
        return reject()
      queries.push(url)
      if (url.pathname === '/v1.0/admin/serviceAnnouncement/healthOverviews') {
        return route.fulfill({
          headers,
          json: { value: [{ id: 'mail', service: 'Exempelpost', status: 'serviceOperational' }] },
        })
      }
      if (url.pathname === '/v1.0/users') {
        return route.fulfill({
          headers,
          json: {
            value: [
              {
                id: 'test-user',
                displayName: "O'Brien Test",
                mail: 'obrien@example.org',
                accountEnabled: true,
                onPremisesSyncEnabled: true,
                onPremisesLastSyncDateTime: '2026-01-03T11:00:00Z',
              },
            ],
          },
        })
      }
      return reject()
    }
    if (url.origin !== login) return reject()
    if (url.pathname.endsWith('/.well-known/openid-configuration')) {
      return route.fulfill({
        headers,
        json: {
          issuer,
          authorization_endpoint: `${login}/${tenant}/oauth2/v2.0/authorize`,
          token_endpoint: `${login}/${tenant}/oauth2/v2.0/token`,
          end_session_endpoint: `${login}/${tenant}/oauth2/v2.0/logout`,
        },
      })
    }
    if (url.pathname.endsWith('/authorize')) {
      const params = url.searchParams
      prompts.push(params)
      if (params.get('redirect_uri') !== callback || !params.get('state')) return reject()
      const state = params.get('state')!
      const result = deny
        ? new URLSearchParams({ error: 'access_denied', error_description: 'Fixture rejection', state })
        : new URLSearchParams({ code: 'fixture-code', state })
      return route.fulfill({ status: 302, headers: { location: callback + '#' + result } })
    }
    if (!url.pathname.endsWith('/token')) return reject()
    const body = new URLSearchParams(request.postData() || '')
    if (body.get('grant_type') === 'refresh_token') {
      // Reading users requires interactive approval after the basic sign-in.
      return route.fulfill({
        status: 400,
        headers,
        json: {
          error: 'invalid_grant',
          error_description: 'AADSTS65001: Missing consent',
          suberror: 'consent_required',
        },
      })
    }
    if (body.get('code') !== 'fixture-code' || !body.get('code_verifier')) return reject()
    const prompt = prompts.at(-1)!
    const now = Math.floor(Date.now() / 1000)
    const claims = {
      tid: tenant,
      oid: client,
      sub: client,
      preferred_username: 'test@example.org',
      name: 'Testtekniker',
      iss: issuer,
      aud: client,
      iat: now,
      exp: now + 3600,
      nbf: now - 2,
      nonce: prompt.get('nonce'),
    }
    return route.fulfill({
      headers,
      json: {
        token_type: 'Bearer',
        expires_in: 3600,
        ext_expires_in: 3600,
        scope:
          'User.Read ServiceHealth.Read.All openid profile' +
          (prompt.get('scope')?.includes('User.Read.All') ? ' User.Read.All' : ''),
        access_token: 'fixture-access',
        refresh_token: 'fixture-refresh',
        id_token: encode({ typ: 'JWT', alg: 'RS256' }) + '.' + encode(claims) + '.fixture',
        client_info: encode({ uid: client, utid: tenant }),
      },
    })
  })

  await page.goto(baseURL)
  await page.getByRole('button', { name: 'Anslut domän', exact: true }).click()
  await page.getByLabel('Domän eller tenant-ID').fill('example.org')
  await page.getByLabel('Klient-ID', { exact: true }).fill(client)
  await page.getByRole('button', { name: 'Logga in med Microsoft' }).click()
  return { prompts, queries, unexpected }
}

test('avvisad Microsoft-inloggning lämnar demot orört', async ({ page, baseURL }) => {
  const { prompts, queries, unexpected } = await signIn(page, baseURL, true)
  await expect(page.getByText(/Åtkomst nekad/)).toBeVisible()
  expect(prompts).toHaveLength(1)
  expect(queries).toHaveLength(0)
  expect(unexpected).toEqual([])
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Demoläge' })).toBeVisible()
})

test('inloggning, separat läsåtkomst, användarsökning och lokal utloggning', async ({ page, baseURL }) => {
  const { prompts, queries, unexpected } = await signIn(page, baseURL)
  await expect(page.getByText('Exempelpost')).toBeVisible()
  expect(prompts[0]?.get('code_challenge_method')).toBe('S256')
  expect(prompts[0]?.get('scope')).not.toContain('User.Read.All')
  await expect(page.getByText('Elsa Lindberg')).toHaveCount(0)
  await page.getByRole('navigation').getByRole('button', { name: 'Användare', exact: true }).click()
  await page.getByPlaceholder('Sök på namn, e-post eller UPN').fill("O'Br")
  const consent = page.getByRole('button', { name: 'Ge läsåtkomst' })
  await expect(consent).toBeVisible()
  expect(prompts).toHaveLength(1)
  expect(queries.map((q) => q.pathname)).toEqual(['/v1.0/admin/serviceAnnouncement/healthOverviews'])
  await consent.click()
  await expect(page.getByText("O'Brien Test")).toBeVisible()
  expect(prompts).toHaveLength(2)
  expect(prompts[1]?.get('scope')).toContain('User.Read.All')
  expect(queries[1]?.searchParams.get('$filter')).toContain("startswith(displayName,'O''Br')")
  expect(queries[1]?.searchParams.get('$top')).toBe('50')
  await page.getByText("O'Brien Test").click()
  await expect(page.getByRole('dialog').getByText('AD-synk')).toBeVisible()
  await expect(page.getByRole('dialog').getByText(/^Aktiv ·/)).toBeVisible()
  await page.keyboard.press('Escape')
  const storage = await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))
  expect(storage).not.toMatch(/fixture-access|fixture-refresh|obrien@example.org|test@example.org/)
  await page.getByRole('button', { name: 'Anslutning', exact: true }).click()
  await page.getByRole('button', { name: 'Koppla från' }).click()
  await expect(page.getByRole('button', { name: 'Demoläge' })).toBeVisible()
  await expect(page.getByText("O'Brien Test")).toHaveCount(0)
  expect(unexpected).toEqual([])
})
