import { afterEach, describe, expect, it, vi } from 'vitest'
import { analyzeHeaders, checkMailDns, findErrors, publicDomain, subnet } from './diagnostics'

describe('Supportverktyg för e-postdomäner', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('normaliserar namn och kräver en registrerbar domän under ett ICANN-suffix', async () => {
    expect(await publicDomain('  MAIL.Microsoft.com.  ')).toBe('mail.microsoft.com')
    expect(await publicDomain('företag.se')).toBe('xn--fretag-wxa.se')
    for (const invalid of [
      'com',
      'co.uk',
      '127.0.0.1',
      'localhost',
      'srv.local',
      'host.home.arpa',
      'example.test',
      'corp.internal',
      'https://example.com',
      'user@example.com',
      'example.com:80',
      'example.com\\host',
      'host..se',
      'abc-.se',
      'abc.se?x=3',
      'abc.se#x',
      'ä'.repeat(65) + '.se',
    ]) {
      expect(await publicDomain(invalid), invalid).toBeNull()
    }
  })

  it('avbryter innan begäran vid ogiltig domän', async () => {
    const request = vi.fn()
    vi.stubGlobal('fetch', request)
    await expect(checkMailDns('abc.local', new AbortController().signal)).resolves.toBeNull()
    expect(request).not.toHaveBeenCalled()
  })

  it('visar saknade poster separat från DNS- och nätfel och filtrerar andra TXT-poster', async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({ Status: 0, Answer: [{ type: 15, data: '0 mail.example.com.' }] }),
      )
      .mockResolvedValueOnce(
        Response.json({
          Status: 0,
          Answer: [
            { type: 16, data: '"v=spf1 " "-all"' },
            { type: 16, data: 'verification=123' },
          ],
        }),
      )
      .mockResolvedValueOnce(Response.json({ Status: 0, Answer: [{ type: 16, data: 'v=DMARC1; p=reject' }] }))
      .mockResolvedValueOnce(Response.json({ Status: 3 }))
      .mockResolvedValueOnce(Response.json({ Status: 2 }))
      .mockRejectedValueOnce(new Error())
    vi.stubGlobal('fetch', request)
    const data = await checkMailDns('example.com', new AbortController().signal)
    if (!data) throw new Error('Giltig domän nekades')
    expect(request).toHaveBeenCalledTimes(6)
    for (const [url, config] of request.mock.calls) {
      expect(new URL(url).origin).toBe('https://dns.google')
      expect(config).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error' })
    }
    expect(data[0].values).toEqual(['0 mail.example.com.'])
    expect(data[1].values).toEqual(['v=spf1 -all'])
    expect(data[2].values).toEqual(['v=DMARC1; p=reject'])
    expect(data[3].error).toBeUndefined()
    expect(data[3].values).toEqual([])
    expect(data[4].error).toBeDefined()
    expect(data[5].error).toBeDefined()
  })
})

describe('Sökning i felkoder', () => {
  it('hittar koder i meddelanden med extra text', () => {
    expect(findErrors('AADSTS53003: Access blocked.')[0].code).toBe('AADSTS53003')
    expect(findErrors('53003')[0].code).toBe('AADSTS53003')
    expect(findErrors('550 5.7.1')[0].code).toBe('5.7.1')
    expect(findErrors('5.1.10')[0].code).toBe('550 5.1.10')
    expect(findErrors('80070005')[0].code).toBe('0x80070005')
    expect(findErrors('0x87d1041c')[0].area).toBe('Intune')
  })

  it('filtrerar på både område och sökord utan att förväxla längre koder', () => {
    expect(findErrors('kontot låst', 'Entra ID')[0].code).toBe('AADSTS50053')
    expect(findErrors('kontot låst', 'Intune')).toHaveLength(0)
    expect(findErrors('AADSTS530032')).toHaveLength(0)
  })
})

describe('Nätkalkylator', () => {
  it('hanterar nät långt upp i IPv4-rymden utan teckenfel', () => {
    expect(subnet('192.168.11.44/23')).toEqual({
      prefix: 23,
      network: '192.168.10.0',
      netmask: '255.255.254.0',
      broadcast: '192.168.11.255',
      first: '192.168.10.1',
      last: '192.168.11.254',
      hosts: 510,
    })
    expect(subnet('128.0.0.1/0')).toMatchObject({ netmask: '0.0.0.0', network: '0.0.0.0', hosts: 4294967294 })
  })

  it('skiljer på punktlänk och enskild värdadress', () => {
    expect(subnet('192.0.2.1/31')).toMatchObject({
      first: '192.0.2.0',
      last: '192.0.2.1',
      hosts: 2,
      broadcast: null,
    })
    expect(subnet('192.0.2.1/32')).toMatchObject({
      first: '192.0.2.1',
      last: '192.0.2.1',
      hosts: 1,
      broadcast: null,
    })
  })

  it('avvisar ogiltiga värden utan att gissa prefix', () => {
    for (const invalid of [
      '10.0.0.1',
      '10.0.0.1/33',
      '10.0.0.1/',
      '0.0./0',
      '1.2.3.256/24',
      '1.2.03.4/2',
      '1.2.3.4/2/3',
    ]) {
      expect(subnet(invalid), invalid).toBeNull()
    }
  })
})

describe('Analys av meddelandehuvuden', () => {
  it('läser radbrytningar, flera DKIM-kontroller och mottagare i tidsordning', () => {
    const result = analyzeHeaders(
      [
        'Received: from a.example by b.example; Wed, 1 Jan 2025 09:11:07 +0000',
        'Received: by a.example; Wed, 1 Jan 2025 09:11:01 +0000',
        'authentication-results: SPF=softfail; dKim=none;',
        '\tdkim=pass; dmarc=fail; compauth=pass',
        'Authentication-Results: spf=pass',
        'From: support@example.org',
        '',
        'Reply-to: ex@example.org',
      ].join('\r\n'),
    )
    expect(result?.authCount).toBe(2)
    expect(result?.checks.map((c) => c.values)).toEqual([['softfail'], ['none', 'pass'], ['fail'], ['pass']])
    expect(result?.details).toEqual([['From', 'support@example.org']])
    expect(result?.hops.map((hop) => hop.server)).toEqual(['a.example', 'b.example'])
  })

  it('ignorerar annan text och ignorerar rubriker inuti brevtexten', () => {
    expect(analyzeHeaders('Ingen rubrik')).toBeNull()
    expect(analyzeHeaders('From: support@example.org\n\nAuthentication-Results: spf=pass')?.authCount).toBe(0)
  })
})
