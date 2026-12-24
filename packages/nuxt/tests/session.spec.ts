import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { createApp, toNodeListener } from 'h3'
import { ensureAdminApp } from 'vuefire/server'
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
import scopedLogout from '../src/runtime/auth/scoped-logout'
import { sessionAdminApp } from '../src/runtime/admin/session'
import { logger } from '../src/runtime/logging'

const tenant = vi.hoisted(() => {
  const verify = vi.fn()
  const mint = vi.fn().mockResolvedValue('tenant-session')
  return {
    config: {} as { tenantId?: string },
    admin: {} as { projectId?: string },
    authForTenant: vi.fn(() => ({
      verifyIdToken: verify,
      createSessionCookie: mint,
    })),
    verify,
    mint,
  }
})
const { mint, auth, verify } = vi.hoisted(() => ({
  verify: vi.fn().mockImplementation(async () => ({
    aud: 'demo-vuefire',
    iat: Math.floor(Date.now() / 1000),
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
    public: {
      vuefire: { config: { projectId: 'demo-vuefire' }, auth: tenant.config },
    },
    vuefire: { auth, admin: { options: tenant.admin } },
  }),
}))
vi.mock('vuefire/server', () => ({
  ensureAdminApp: vi.fn(() => ({ options: {} })),
}))
vi.mock('firebase-admin/auth', () => ({
  getAuth: () => ({
    verifyIdToken: verify,
    createSessionCookie: mint,
    tenantManager: () => ({ authForTenant: tenant.authForTenant }),
  }),
}))

describe('session verification', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    delete tenant.config.tenantId
    delete tenant.admin.projectId
    auth.sessionCookie = true
  })

  const server = createServer(
    toNodeListener(createApp().use(scopedLogout).use(handler))
  )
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

  async function post(token?: unknown, tenantId?: string, verifyOnly = false) {
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Missing port')
    const response = await fetch(`http://127.0.0.1:${address.port}/`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(verifyOnly && { 'x-vuefire-verify-only': '1' }),
      },
      body: JSON.stringify({ token, tenantId }),
    })
    await response.text()
    return response
  }

  it('validates a pending redirect without setting or expiring the shared cookie', async () => {
    const valid = await post('token', undefined, true)
    expect(valid.status).toBe(201)
    expect(valid.headers.has('set-cookie')).toBe(false)
    expect(mint).toHaveBeenCalledTimes(1)
    verify.mockRejectedValueOnce({ code: 'auth/invalid-id-token' })
    const invalid = await post('invalid', undefined, true)
    expect(invalid.status).toBe(401)
    expect(invalid.headers.has('set-cookie')).toBe(false)
  })

  it.each([undefined, '', null, 123])(
    'rejects a verify-only POST with token %j without clearing the cookie',
    async (token) => {
      const response = await post(token, undefined, true)
      expect(response.status).toBe(401)
      expect(response.headers.has('set-cookie')).toBe(false)
      expect(verify).not.toHaveBeenCalled()
      expect(mint).not.toHaveBeenCalled()
    }
  )

  it.each([
    {},
    { sessionToClear: '' },
    { sessionToClear: 123 },
    { sessionToClear: 'rendered', token: 'id-token' },
  ])(
    'rejects an unsafe scoped logout %j without touching the cookie',
    async (body) => {
      const address = server.address()
      if (!address || typeof address === 'string')
        throw new Error('Missing port')
      const response = await fetch(
        `http://127.0.0.1:${address.port}/account/_vuefire/clear-session`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-vuefire-clear-session': '1',
            cookie: '__session=rendered',
          },
          body: JSON.stringify(body),
        }
      )
      expect(response.status).toBe(400)
      expect(response.headers.has('set-cookie')).toBe(false)
      expect(verify).not.toHaveBeenCalled()
      expect(mint).not.toHaveBeenCalled()
    }
  )

  it.each(['rendered', 'replaced', undefined])(
    'only clears the exact session rendered before a failed redirect (cookie: %s)',
    async (cookie) => {
      const address = server.address()
      if (!address || typeof address === 'string')
        throw new Error('Missing port')
      const response = await fetch(`http://127.0.0.1:${address.port}/`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(cookie && { cookie: '__session=' + cookie }),
        },
        body: JSON.stringify({
          sessionToClear: createHash('sha256').update('rendered').digest('hex'),
        }),
      })
      expect(response.status).toBe(204)
      if (cookie === 'rendered')
        expect(response.headers.get('set-cookie')).toContain('Max-Age=0')
      else expect(response.headers.has('set-cookie')).toBe(false)
      expect(verify).not.toHaveBeenCalled()
      expect(mint).not.toHaveBeenCalled()
    }
  )

  it('preserves Admin project resolution instead of injecting the web project', () => {
    sessionAdminApp('demo-one', undefined)
    sessionAdminApp('demo-two', { projectId: 'demo-two' })
    expect(vi.mocked(ensureAdminApp).mock.calls).toEqual([
      [undefined],
      [{ projectId: 'demo-two' }],
    ])
    expect(() =>
      sessionAdminApp('demo-one', { projectId: 'demo-two' })
    ).toThrow(/matching Firebase projects/)
    expect(ensureAdminApp).toHaveBeenCalledTimes(2)
  })

  it('does not mint a cookie for a project inferred from different credentials', async () => {
    verify.mockResolvedValueOnce({ aud: 'other', iat: Date.now() / 1000 })
    const response = await post('id-token')
    expect(response.status).toBe(401)
    expect(response.headers.has('set-cookie')).toBe(false)
    expect(mint).not.toHaveBeenCalled()
  })

  it.each([undefined, 'demo-vuefire'])(
    'rejects a different platform or cached Admin project (configured: %s)',
    async (projectId) => {
      tenant.admin.projectId = projectId
      vi.mocked(ensureAdminApp, { partial: true }).mockReturnValueOnce({
        options: { projectId: 'platform-project' },
      })
      const response = await post('id-token')
      expect(response.status).toBe(500)
      expect(response.headers.has('set-cookie')).toBe(false)
      expect(verify).not.toHaveBeenCalled()
      expect(mint).not.toHaveBeenCalled()
    }
  )

  it('refuses inconsistent runtime projects before verification and accepts matching overrides', async () => {
    tenant.admin.projectId = 'another-project'
    const response = await post('id-token')
    expect(response.status).toBe(500)
    expect(response.headers.has('set-cookie')).toBe(false)
    expect(ensureAdminApp).not.toHaveBeenCalled()
    expect(verify).not.toHaveBeenCalled()
    expect(mint).not.toHaveBeenCalled()
    tenant.admin.projectId = 'demo-vuefire'
    expect((await post('id-token')).status).toBe(201)
  })

  it('verifies and mints with the configured tenant only', async () => {
    tenant.config.tenantId = 'tenant-a'
    auth.sessionCookie = { checkRevoked: false }
    tenant.verify.mockResolvedValueOnce({
      aud: 'demo-vuefire',
      uid: 'shared',
      firebase: { tenant: 'tenant-a' },
      iat: Math.floor(Date.now() / 1000),
    })
    const response = await post('id-token', 'tenant-b')
    expect(response.status).toBe(201)
    expect(response.headers.get('set-cookie')).toContain(
      '__session=tenant-session'
    )
    expect(tenant.authForTenant).toHaveBeenCalledWith('tenant-a')
    expect(ensureAdminApp).toHaveBeenCalledWith(tenant.admin)
    expect(tenant.verify).toHaveBeenCalledWith('id-token', true)
    expect(tenant.mint).toHaveBeenCalledWith('id-token', {
      expiresIn: 432000000,
    })
    expect(verify).not.toHaveBeenCalled()
    expect(mint).not.toHaveBeenCalled()
  })

  it.each([
    ['tenant-a', 'tenant-b'],
    ['tenant-a', undefined],
    [undefined, 'tenant-b'],
  ])(
    'rejects a foreign token without clearing the current session (scope: %s, claim: %s)',
    async (expected, claim) => {
      tenant.config.tenantId = expected
      const verifier = expected ? tenant.verify : verify
      verifier.mockResolvedValueOnce({
        aud: 'demo-vuefire',
        uid: 'shared',
        firebase: { tenant: claim },
        iat: Math.floor(Date.now() / 1000),
      })
      const response = await post('id-token', claim)
      expect(response.status).toBe(401)
      expect(response.headers.has('set-cookie')).toBe(false)
      expect(verifier).toHaveBeenCalledWith('id-token', true)
      expect(tenant.mint).not.toHaveBeenCalled()
      expect(mint).not.toHaveBeenCalled()
    }
  )

  it.each([
    ['auth/mismatching-tenant-id', 401],
    ['auth/id-token-revoked', 401],
    ['auth/internal-error', 500],
  ] as const)(
    'handles tenant verification failure %s',
    async (code, status) => {
      tenant.config.tenantId = 'tenant-a'
      tenant.verify.mockRejectedValueOnce({ code })
      const response = await post('id-token')
      expect(response.status).toBe(status)
      if (code === 'auth/id-token-revoked') {
        expect(response.headers.get('set-cookie')).toContain('Max-Age=0')
      } else {
        expect(response.headers.has('set-cookie')).toBe(false)
      }
      expect(verify).not.toHaveBeenCalled()
      expect(mint).not.toHaveBeenCalled()
      expect(tenant.mint).not.toHaveBeenCalled()
    }
  )

  function tokenWithClaims(firebase: unknown) {
    const payload = Buffer.from(JSON.stringify({ firebase })).toString(
      'base64url'
    )
    return `header.${payload}.signature`
  }

  it.each([
    ['tenant-a', 'tenant-b', 'auth/user-not-found'],
    ['tenant-a', undefined, 'auth/user-disabled'],
    [undefined, 'tenant-b', 'auth/id-token-revoked'],
    ['tenant-a', 'tenant-b', 'auth/id-token-expired'],
    ['tenant-a', undefined, 'auth/id-token-expired'],
    [undefined, 'tenant-b', 'auth/id-token-expired'],
  ])(
    'keeps a newer cookie when a foreign token is rejected before the tenant check (%s, %s, %s)',
    async (expected, claim, code) => {
      tenant.config.tenantId = expected
      const verifier = expected ? tenant.verify : verify
      verifier.mockRejectedValueOnce({ code })
      const response = await post(tokenWithClaims({ tenant: claim }))
      expect(response.status).toBe(401)
      expect(response.headers.has('set-cookie')).toBe(false)
      expect(tenant.mint).not.toHaveBeenCalled()
      expect(mint).not.toHaveBeenCalled()
    }
  )

  it.each([
    ['invalid.not-json.signature', 'auth/user-not-found'],
    [tokenWithClaims({ tenant: 'tenant-a' }), 'auth/user-not-found'],
    [tokenWithClaims({ tenant: 'tenant-a' }), 'auth/id-token-expired'],
    [tokenWithClaims({ tenant: 42 }), 'auth/id-token-expired'],
    [tokenWithClaims({ tenant: 'tenant-b' }), 'auth/invalid-id-token'],
    [tokenWithClaims([]), 'auth/user-not-found'],
    [tokenWithClaims({ tenant: 42 }), 'auth/user-not-found'],
    [tokenWithClaims('tenant-b'), 'auth/user-not-found'],
  ])(
    'still clears the cookie for a rejected local or malformed token (%#)',
    async (token, code) => {
      tenant.config.tenantId = 'tenant-a'
      tenant.verify.mockRejectedValueOnce({ code })
      const response = await post(token)
      expect(response.status).toBe(401)
      expect(response.headers.get('set-cookie')).toContain('Max-Age=0')
      expect(tenant.mint).not.toHaveBeenCalled()
    }
  )

  it('rejects a malformed tenant configuration before accessing the SDK tenant cache', async () => {
    tenant.config.tenantId = 'constructor'
    const response = await post('id-token')
    expect(response.status).toBe(500)
    expect(response.headers.has('set-cookie')).toBe(false)
    expect(tenant.authForTenant).not.toHaveBeenCalled()
    expect(verify).not.toHaveBeenCalled()
  })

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
      iat: Math.floor(Date.now() / 1000) - 600,
    })
    const stale = await post('stale-token')
    expect(stale.status).toBe(401)
    const cookie = stale.headers.get('set-cookie')!.split('; ')
    expect(cookie).toEqual(expect.arrayContaining(['Max-Age=0', 'Path=/app']))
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

  it.each([undefined, 'tenant-a'])(
    'clears the cookie on sign-out for %s',
    async (tenantId) => {
      tenant.config.tenantId = tenantId
      const response = await post()
      expect(response.status).toBe(204)
      expect(response.headers.get('set-cookie')).toContain('Max-Age=0')
      expect(tenant.authForTenant).not.toHaveBeenCalled()
      expect(verify).not.toHaveBeenCalled()
    }
  )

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
