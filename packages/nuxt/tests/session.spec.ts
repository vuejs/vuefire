import { createServer } from 'node:http'
import { createApp, toNodeListener } from 'h3'
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import handler from '../src/runtime/auth/api.session-verification'
import { logger } from '../src/runtime/logging'

const { mint, auth, verify, web, tenant } = vi.hoisted(() => ({
  web: {
    authTenantId: undefined as string | undefined,
    config: { projectId: 'demo-vuefire' as string | undefined },
  },
  tenant: { verifyIdToken: vi.fn(), createSessionCookie: vi.fn() },
  verify: vi.fn(async () => ({
    iat: Math.floor(Date.now() / 1000),
    aud: 'demo-vuefire',
    firebase: {} as { tenant?: string },
  })),
  mint: vi.fn().mockResolvedValue('test-session'),
  auth: {
    sessionCookie: true as
      | boolean
      | {
          maxAge?: number
          path?: string
          domain?: string
          sameSite?: 'lax' | 'strict' | 'none'
          secure?: boolean
          httpOnly?: boolean
          checkRevoked?: boolean
        },
  },
}))

vi.mock('nitropack/runtime', () => ({
  useRuntimeConfig: () => ({
    public: { vuefire: web },
    vuefire: { auth },
  }),
}))
vi.mock('vuefire/server', () => ({ ensureAdminApp: vi.fn() }))
vi.mock('firebase-admin/auth', () => ({
  getAuth: () => ({
    tenantManager: () => ({ authForTenant: () => tenant }),
    verifyIdToken: verify,
    createSessionCookie: mint,
  }),
}))

describe('session verification', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    web.authTenantId = undefined
    web.config.projectId = 'demo-vuefire'
    auth.sessionCookie = true
  })

  const server = createServer(toNodeListener(createApp().use(handler)))
  beforeAll(
    () =>
      new Promise<void>((resolve) => {
        server.listen(0, '127.0.0.1', resolve)
      })
  )
  afterAll(
    () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()))
      })
  )

  async function post(token?: unknown) {
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Missing port')
    const response = await fetch(`http://127.0.0.1:${address.port}/`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token }),
    })
    await response.text()
    return response
  }

  it.each([
    [true, 432000],
    [{ maxAge: 600 }, 600],
  ] as const)(
    'uses seconds for the browser with %j',
    async (options, seconds) => {
      auth.sessionCookie = options
      const response = await post('test-token')
      expect(response.status).toBe(201)
      expect(mint).toHaveBeenCalledWith('test-token', { expiresIn: 432000000 })
      const cookie = response.headers.get('set-cookie')!.split('; ')
      expect(cookie).toEqual(
        expect.arrayContaining([
          '__session=test-session',
          `Max-Age=${seconds}`,
          'HttpOnly',
          'Secure',
        ])
      )
    }
  )

  it.each([
    'auth/invalid-id-token',
    'auth/id-token-expired',
    'auth/id-token-revoked',
    'auth/user-disabled',
    'auth/user-not-found',
  ])('clears the cookie and rejects %s', async (code) => {
    mint.mockClear()
    verify.mockRejectedValueOnce({ code })
    const response = await post('invalid')
    expect(response.status).toBe(401)
    expect(response.headers.get('set-cookie')).toContain('Max-Age=0')
    expect(mint).not.toHaveBeenCalled()
  })

  it('checks revocation on verifyIdToken and rejects stale ID tokens with 401 and cookie removal', async () => {
    verify.mockClear()
    mint.mockClear()
    auth.sessionCookie = { path: '/app', checkRevoked: true }
    const ok = await post('fresh-token')
    expect(ok.status).toBe(201)
    expect(verify).toHaveBeenLastCalledWith('fresh-token', true)
    expect(ok.headers.get('set-cookie')).not.toContain('checkRevoked')

    verify.mockResolvedValueOnce({
      aud: 'demo-vuefire',
      firebase: {},
      iat: Math.floor(Date.now() / 1000) - 600,
    })
    const stale = await post('stale-token')
    expect(stale.status).toBe(401)
    const cookie = stale.headers.get('set-cookie')!.split('; ')
    expect(cookie).toEqual(expect.arrayContaining(['Max-Age=0', 'Path=/app']))
  })

  it('accepts a project inferred from credentials if the web config omits it', async () => {
    web.config.projectId = undefined
    expect((await post('valid')).status).toBe(201)
  })

  it('rejects a foreign tenant without clearing the existing session', async () => {
    verify.mockRejectedValueOnce({ code: 'auth/mismatching-tenant-id' })
    verify.mockResolvedValueOnce({
      iat: Math.floor(Date.now() / 1000),
      aud: 'demo-vuefire',
      firebase: { tenant: 'other' },
    })
    for (const token of ['rejected-by-sdk', 'verified-for-other-tenant']) {
      const response = await post(token)
      expect(response.status).toBe(401)
      expect(response.headers.has('set-cookie')).toBe(false)
    }
    expect(mint).not.toHaveBeenCalled()
  })

  it('keeps a tenant session when the UID lookup fails before the tenant check', async () => {
    web.authTenantId = 'alpha'
    tenant.verifyIdToken.mockRejectedValueOnce({ code: 'auth/user-not-found' })
    const response = await post('foreign-uid')
    expect(response.status).toBe(401)
    expect(response.headers.has('set-cookie')).toBe(false)
    expect(tenant.verifyIdToken).toHaveBeenCalledExactlyOnceWith(
      'foreign-uid',
      true
    )
    expect(tenant.createSessionCookie).not.toHaveBeenCalled()
  })

  it('verifies and mints only for the configured project and tenant', async () => {
    web.authTenantId = 'alpha'
    const claims = {
      iat: Math.floor(Date.now() / 1000),
      aud: 'demo-vuefire',
      firebase: { tenant: 'alpha' },
    }
    tenant.verifyIdToken
      .mockResolvedValueOnce(claims)
      .mockResolvedValueOnce({ ...claims, aud: 'other' })
      .mockResolvedValueOnce({ ...claims, firebase: {} })
    tenant.createSessionCookie.mockResolvedValueOnce('test-session')
    expect((await post('valid')).status).toBe(201)
    expect(tenant.verifyIdToken).toHaveBeenCalledWith('valid', true)
    expect((await post('other-project')).status).toBe(401)
    expect((await post('no-tenant')).status).toBe(401)
    expect(tenant.createSessionCookie).toHaveBeenCalledOnce()
    expect(verify).not.toHaveBeenCalled()
    expect(mint).not.toHaveBeenCalled()
  })

  it.each([
    'Decoding Firebase ID token failed. Make sure you passed the entire string JWT which represents an ID token.',
    'Firebase ID token has invalid signature.',
    'Firebase ID token has incorrect "aud" (audience) claim.',
  ])(
    'clears the cookie when verification rejects the token with %j',
    async (message) => {
      mint.mockClear()
      verify.mockRejectedValueOnce({ code: 'auth/argument-error', message })
      const response = await post('invalid')
      expect(response.status).toBe(401)
      expect(response.headers.get('set-cookie')).toContain('Max-Age=0')
      expect(mint).not.toHaveBeenCalled()
    }
  )

  it.each(['', null, 0, false, {}])(
    'rejects malformed input %j before verification',
    async (token) => {
      verify.mockClear()
      const response = await post(token)
      expect(response.status).toBe(401)
      expect(response.headers.get('set-cookie')).toContain('Max-Age=0')
      expect(verify).not.toHaveBeenCalled()
    }
  )

  it.each([
    [401, 'invalid'],
    [204, undefined],
  ] as const)(
    'clears the cookie with matching attributes on HTTP %i',
    async (status, token) => {
      auth.sessionCookie = {
        path: '/app',
        domain: 'example.com',
        sameSite: 'strict',
        maxAge: 600,
      }
      const created = await post('valid')
      expect(created.headers.get('set-cookie')).toContain('Path=/app')
      expect(created.headers.get('set-cookie')).toContain('Domain=example.com')
      if (token) verify.mockRejectedValueOnce({ code: 'auth/invalid-id-token' })
      const response = await post(token)
      expect(response.status).toBe(status)
      const cookie = response.headers.get('set-cookie')!.split('; ')
      expect(cookie).toEqual(
        expect.arrayContaining([
          'Max-Age=0',
          'Path=/app',
          'Domain=example.com',
          'HttpOnly',
          'Secure',
          'SameSite=Strict',
        ])
      )
    }
  )

  it.each([
    { code: 'auth/internal-error' },
    {
      code: 'auth/argument-error',
      message:
        'Error fetching public keys: Error while making request: read ECONNRESET',
    },
    { code: 'auth/argument-error' },
  ])('keeps the session when verification fails with %j', async (error) => {
    verify.mockRejectedValueOnce(error)
    const response = await post('test-token')
    expect(response.status).toBe(500)
    expect(response.headers.has('set-cookie')).toBe(false)
  })

  it.each(['verify', 'mint'])(
    'sanitizes %s failures and preserves existing cookies',
    async (step) => {
      const log = vi.spyOn(logger, 'error').mockImplementation(() => {})
      try {
        const failure = {
          code: 'auth/internal-error',
          message: 'private-test-value',
        }
        if (step === 'verify') verify.mockRejectedValueOnce(failure)
        else mint.mockRejectedValueOnce(failure)
        const response = await post('test-token')
        expect(response.status).toBe(500)
        expect(response.headers.has('set-cookie')).toBe(false)
        expect(JSON.stringify(log.mock.calls)).not.toContain(
          'private-test-value'
        )
        expect(log).toHaveBeenCalledOnce()
      } finally {
        log.mockRestore()
      }
    }
  )

  it('clears the cookie on sign-out', async () => {
    const response = await post()
    expect(response.status).toBe(204)
    expect(response.headers.get('set-cookie')).toContain('Max-Age=0')
  })

  it.each([
    [
      'form-encoded body',
      { 'content-type': 'application/x-www-form-urlencoded' },
      'token=test-token',
    ],
    [
      'text/plain body',
      { 'content-type': 'text/plain' },
      JSON.stringify({ token: 'test-token' }),
    ],
    [
      'cross-origin Origin header',
      { 'content-type': 'application/json', origin: 'https://evil.example' },
      JSON.stringify({ token: 'test-token' }),
    ],
    [
      'null Origin header',
      { 'content-type': 'application/json', origin: 'null' },
      JSON.stringify({ token: 'test-token' }),
    ],
    [
      'cross-site Sec-Fetch-Site header',
      { 'content-type': 'application/json', 'sec-fetch-site': 'cross-site' },
      JSON.stringify({ token: 'test-token' }),
    ],
    [
      'same-site Sec-Fetch-Site header',
      { 'content-type': 'application/json', 'sec-fetch-site': 'same-site' },
      JSON.stringify({ token: 'test-token' }),
    ],
    [
      'cross-origin Referer header',
      {
        'content-type': 'application/json',
        referer: 'https://evil.example/login',
      },
      JSON.stringify({ token: 'test-token' }),
    ],
  ])(
    'rejects CSRF attempt (%s) without mutating cookies',
    async (_label, headers, body) => {
      verify.mockClear()
      const address = server.address()
      if (!address || typeof address === 'string')
        throw new Error('Missing port')
      const response = await fetch(`http://127.0.0.1:${address.port}/`, {
        method: 'POST',
        headers,
        body,
      })
      await response.text()
      expect(response.status).toBe(403)
      expect(response.headers.has('set-cookie')).toBe(false)
      expect(verify).not.toHaveBeenCalled()
    }
  )

  it.each([
    [
      'a forwarding proxy without Sec-Fetch-Site',
      {
        'x-forwarded-host': 'app.example.com',
        'x-forwarded-proto': 'https',
      },
    ],
    [
      'several proxies',
      {
        'sec-fetch-site': 'same-origin',
        'x-forwarded-host': 'app.example.com',
        'x-forwarded-proto': 'https,http',
      },
    ],
    ['a proxy that forwards no headers', { 'sec-fetch-site': 'same-origin' }],
  ])('accepts same-origin JSON requests behind %s', async (_label, headers) => {
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Missing port')
    const response = await fetch(`http://127.0.0.1:${address.port}/`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'https://app.example.com',
        ...headers,
      },
      body: JSON.stringify({ token: 'test-token' }),
    })
    await response.text()
    expect(response.status).toBe(201)
    expect(response.headers.get('set-cookie')).toContain(
      '__session=test-session'
    )
  })
})
