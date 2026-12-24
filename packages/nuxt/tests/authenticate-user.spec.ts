import { createHash } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import authenticateUserPlugin from '../src/runtime/auth/plugin-authenticate-user.server'
import { DECODED_ID_TOKEN_SYMBOL, UserSymbol } from '../src/runtime/constants'
import { logger } from '../src/runtime/logging'

const {
  config,
  sessionCookie,
  getAdminAuth,
  createCustomToken,
  authForTenant,
  tenantCustomToken,
  signInWithCustomToken,
  setResponseHeader,
  vueFireAuthServer,
  requestEvent,
} = vi.hoisted(() => {
  const createCustomToken = vi.fn(async (uid: string) => `custom-${uid}`)
  const tenantCustomToken = vi.fn(async (uid: string) => `tenant-${uid}`)
  const authForTenant = vi.fn(() => ({ createCustomToken: tenantCustomToken }))
  return {
    config: {} as { tenantId?: string },
    sessionCookie: {} as { path?: string },
    // like firebase-admin: without an app, getAuth() falls back to the default app and throws if there is none
    getAdminAuth: vi.fn((app?: unknown) => {
      if (!app) throw new Error('The default Firebase app does not exist.')
      return { createCustomToken, tenantManager: () => ({ authForTenant }) }
    }),
    createCustomToken,
    authForTenant,
    tenantCustomToken,
    signInWithCustomToken: vi.fn(),
    setResponseHeader: vi.fn(),
    vueFireAuthServer: vi.fn(),
    requestEvent: { context: {} as Record<string, unknown> },
  }
})

vi.mock('#imports', () => ({
  defineNuxtPlugin: (fn: unknown) => fn,
  useRequestEvent: () => requestEvent,
  useRuntimeConfig: () => ({
    public: { vuefire: { auth: config, config: { projectId: 'demo-one' } } },
    vuefire: { auth: { sessionCookie } },
  }),
}))
vi.mock('firebase-admin/auth', () => ({
  getAuth: getAdminAuth,
}))
vi.mock('firebase/auth', () => ({
  signInWithCustomToken,
}))
vi.mock('h3', () => ({
  getCookie: () => 'private-session-cookie',
  setResponseHeader,
}))
vi.mock('vuefire/server', () => ({
  AUTH_COOKIE_NAME: '__session',
  ensureAdminApp: vi.fn(() => ({ name: 'vuefire-admin', options: {} })),
  VueFireAuthServer: vueFireAuthServer,
}))

describe('plugin-authenticate-user.server', () => {
  beforeEach(() => {
    delete config.tenantId
    delete sessionCookie.path
    authForTenant.mockClear()
    tenantCustomToken.mockClear()
    getAdminAuth.mockClear()
    createCustomToken.mockClear()
    signInWithCustomToken.mockClear()
    setResponseHeader.mockClear()
    vueFireAuthServer.mockClear()
    requestEvent.context = {}
  })

  function tenantRequest(
    tenantId: string | undefined,
    currentUser: { uid: string; tenantId?: string } | null
  ) {
    return {
      $firebaseApp: {},
      $firebaseAdminApp: {},
      $firebaseAuth: { tenantId: config.tenantId, currentUser },
      vueApp: {},
      payload: {},
      [DECODED_ID_TOKEN_SYMBOL]: {
        uid: 'shared',
        firebase: { tenant: tenantId },
      },
    }
  }

  it('passes the runtime cookie path only to authenticated pages', async () => {
    sessionCookie.path = '/account'
    config.tenantId = 'alpha'
    const user = { uid: 'shared', tenantId: 'alpha' }
    const account = tenantRequest('alpha', user)
    const guest = tenantRequest('beta', user)
    await (authenticateUserPlugin as (app: unknown) => Promise<void>)(account)
    await (authenticateUserPlugin as (app: unknown) => Promise<void>)(guest)
    expect(account.payload).toHaveProperty('vuefireSessionPath', '/account')
    expect(guest.payload).not.toHaveProperty('vuefireSessionPath')
    expect(guest.payload).not.toHaveProperty('vuefireSessionHash')
  })

  it('replaces a cached user with the same UID from another tenant and reuses only the matching user', async () => {
    config.tenantId = 'alpha'
    const app = tenantRequest('alpha', { uid: 'shared', tenantId: 'beta' })
    const user = { uid: 'shared', tenantId: 'alpha' }
    signInWithCustomToken.mockImplementationOnce(async () => {
      app.$firebaseAuth.currentUser = user
    })
    await (authenticateUserPlugin as (app: unknown) => Promise<void>)(app)
    expect(getAdminAuth).toHaveBeenCalledWith({
      name: 'vuefire-admin',
      options: {},
    })
    expect(authForTenant).toHaveBeenCalledWith('alpha')
    expect(tenantCustomToken).toHaveBeenCalledWith('shared')
    expect(createCustomToken).not.toHaveBeenCalled()
    expect(signInWithCustomToken).toHaveBeenCalledWith(
      app.$firebaseAuth,
      'tenant-shared'
    )
    expect(requestEvent.context.user).toBe(user)
    expect(app.payload).toMatchObject({ vuefireUser: user })
    const next = tenantRequest('alpha', user)
    await (authenticateUserPlugin as (app: unknown) => Promise<void>)(next)
    expect(signInWithCustomToken).toHaveBeenCalledTimes(1)
    expect(next.payload).toMatchObject({ vuefireUser: user })
  })

  it.each([
    ['alpha', 'beta'],
    ['alpha', undefined],
    [undefined, 'alpha'],
  ])(
    'rejects a session outside the configured tenant (%s, %s)',
    async (configured, claimed) => {
      config.tenantId = configured
      const app = tenantRequest(claimed, { uid: 'shared', tenantId: claimed })
      await (authenticateUserPlugin as (app: unknown) => Promise<void>)(app)
      expect(getAdminAuth).not.toHaveBeenCalled()
      expect(app.payload).toEqual({})
      expect(requestEvent.context.user).toBeUndefined()
      expect(vueFireAuthServer).toHaveBeenCalledWith(
        app.$firebaseApp,
        app.vueApp,
        null
      )
    }
  )

  it.each([
    { uid: 'shared', tenantId: 'beta' },
    { uid: 'other', tenantId: 'alpha' },
    null,
  ])(
    'does not expose a mismatched SDK user after sign-in (%j)',
    async (user) => {
      config.tenantId = 'alpha'
      const app = tenantRequest('alpha', null)
      signInWithCustomToken.mockImplementationOnce(async () => {
        app.$firebaseAuth.currentUser = user
      })
      await (authenticateUserPlugin as (app: unknown) => Promise<void>)(app)
      expect(signInWithCustomToken).toHaveBeenCalledTimes(1)
      expect(app.payload).toEqual({})
      expect(requestEvent.context.user).toBeUndefined()
      expect(vueFireAuthServer).toHaveBeenCalledWith(
        app.$firebaseApp,
        app.vueApp,
        null
      )
    }
  )

  it('strips secret tokens and apiKey from payload.vuefireUser and marks authenticated SSR uncacheable', async () => {
    const firebaseUser = {
      uid: 'uid-123',
      email: 'alice@example.com',
      emailVerified: true,
      displayName: 'Alice',
      isAnonymous: false,
      photoURL: 'https://example.com/alice.png',
      phoneNumber: null,
      tenantId: null,
      providerId: 'firebase',
      apiKey: 'secret-api-key',
      refreshToken: 'secret-refresh-token',
      stsTokenManager: {
        refreshToken: 'secret-refresh-token',
        accessToken: 'secret-access-token',
        expirationTime: 1893456000000,
      },
      providerData: [
        {
          uid: 'alice-provider',
          displayName: 'Alice',
          email: 'alice@example.com',
          phoneNumber: null,
          photoURL: 'https://example.com/alice.png',
          providerId: 'password',
          extraSecret: 'should-not-leak',
        },
      ],
      metadata: {
        creationTime: '2026-01-01T00:00:00Z',
        lastSignInTime: '2026-12-13T00:00:00Z',
      },
      toJSON() {
        return {
          uid: this.uid,
          email: this.email,
          apiKey: this.apiKey,
          stsTokenManager: this.stsTokenManager,
        }
      },
    }

    const auth = { currentUser: null as unknown }
    signInWithCustomToken.mockImplementationOnce(async () => {
      auth.currentUser = firebaseUser
    })

    const firebaseApp = { name: 'auth:uid-123:abc' }
    const vueApp = { id: 'vue-app-1' }
    const nuxtApp: Record<string, any> = {
      $firebaseApp: firebaseApp,
      $firebaseAdminApp: {},
      $firebaseAuth: auth,
      vueApp,
      payload: {},
      [DECODED_ID_TOKEN_SYMBOL as unknown as string]: { uid: 'uid-123' },
    }

    await (authenticateUserPlugin as (app: unknown) => Promise<void>)(nuxtApp)

    expect(setResponseHeader).toHaveBeenCalledWith(
      requestEvent,
      'cache-control',
      'private, no-store'
    )
    expect(nuxtApp[UserSymbol as unknown as string]).toBe(firebaseUser)
    expect(requestEvent.context.user).toBe(firebaseUser)
    expect(nuxtApp.payload.vuefireSessionHash).toBe(
      createHash('sha256').update('private-session-cookie').digest('hex')
    )
    expect(JSON.stringify(nuxtApp.payload)).not.toContain(
      'private-session-cookie'
    )
    expect(vueFireAuthServer).toHaveBeenCalledWith(
      firebaseApp,
      vueApp,
      firebaseUser
    )

    const serialized = JSON.stringify(nuxtApp.payload.vuefireUser)
    expect(serialized).not.toContain('stsTokenManager')
    expect(serialized).not.toContain('secret-refresh-token')
    expect(serialized).not.toContain('secret-access-token')
    expect(serialized).not.toContain('secret-api-key')
    expect(serialized).not.toContain('should-not-leak')
    expect(nuxtApp.payload.vuefireUser).toEqual({
      uid: 'uid-123',
      email: 'alice@example.com',
      emailVerified: true,
      displayName: 'Alice',
      isAnonymous: false,
      photoURL: 'https://example.com/alice.png',
      phoneNumber: null,
      tenantId: null,
      providerId: 'firebase',
      providerData: [
        {
          uid: 'alice-provider',
          displayName: 'Alice',
          email: 'alice@example.com',
          phoneNumber: null,
          photoURL: 'https://example.com/alice.png',
          providerId: 'password',
        },
      ],
      metadata: {
        creationTime: '2026-01-01T00:00:00Z',
        lastSignInTime: '2026-12-13T00:00:00Z',
      },
    })
  })

  it('keeps anonymous status local to the verified session for a cached UID (#1613)', async () => {
    const refresh = vi.fn()
    class CachedUser {
      uid = 'shared'
      isAnonymous = false
      getIdTokenResult = vi.fn()
      reload = vi.fn()
      delete = vi.fn()
      getIdToken() {
        refresh(this)
        return Promise.resolve(this.uid)
      }
      toJSON() {
        return { isAnonymous: this.isAnonymous }
      }
    }
    const cached = Object.freeze(new CachedUser())
    const auth = { currentUser: cached }
    async function render(provider: string) {
      const app: Record<string, any> = {
        $firebaseApp: {},
        $firebaseAuth: auth,
        vueApp: {},
        payload: {},
        [DECODED_ID_TOKEN_SYMBOL]: {
          uid: cached.uid,
          firebase: { sign_in_provider: provider },
        },
      }
      await (authenticateUserPlugin as (app: unknown) => Promise<void>)(app)
      const user = app[UserSymbol as unknown as string]
      expect(requestEvent.context.user).toBe(user)
      expect(vueFireAuthServer.mock.lastCall?.[2]).toBe(user)
      expect(app.payload.vuefireUser.isAnonymous).toBe(user.isAnonymous)
      return user
    }

    const anonymous = await render('anonymous')
    const linked = await render('password')
    expect(anonymous.isAnonymous).toBe(true)
    expect(anonymous).toBeInstanceOf(CachedUser)
    expect(anonymous.toJSON().isAnonymous).toBe(true)
    expect(await anonymous.getIdToken()).toBe(cached.uid)
    expect(refresh.mock.calls[0]?.[0]).toBe(cached)
    expect(linked).toBe(cached)
    expect(linked.isAnonymous).toBe(false)
    expect(auth.currentUser).toBe(cached)
    expect(signInWithCustomToken).not.toHaveBeenCalled()
  })

  it.each(['create', 'sign-in'])(
    'fails closed without logging SDK details on %s errors',
    async (step) => {
      const log = vi.spyOn(logger, 'error').mockImplementation(() => {})
      try {
        const failure = new Error('private-test-value')
        if (step === 'create') createCustomToken.mockRejectedValueOnce(failure)
        else signInWithCustomToken.mockRejectedValueOnce(failure)
        const app = {
          $firebaseApp: {},
          $firebaseAdminApp: {},
          $firebaseAuth: { currentUser: { uid: 'old' } },
          vueApp: {},
          payload: {},
          [DECODED_ID_TOKEN_SYMBOL]: { uid: 'current' },
        }
        await (authenticateUserPlugin as (app: unknown) => Promise<void>)(app)
        expect(log).toHaveBeenCalledWith('Server authentication failed')
        expect(app.payload).toEqual({})
        expect(requestEvent.context.user).toBeUndefined()
        expect(vueFireAuthServer).toHaveBeenCalledWith(
          app.$firebaseApp,
          app.vueApp,
          null
        )
      } finally {
        log.mockRestore()
      }
    }
  )

  it('renders anonymous requests without an admin app (SSR + auth without credentials)', async () => {
    const firebaseApp = { name: '[DEFAULT]' }
    const vueApp = { id: 'vue-app-no-admin' }
    const nuxtApp: Record<string, any> = {
      $firebaseApp: firebaseApp,
      $firebaseAuth: { currentUser: null },
      vueApp,
      payload: {},
    }

    await (authenticateUserPlugin as (app: unknown) => Promise<void>)(nuxtApp)

    expect(getAdminAuth).not.toHaveBeenCalled()
    expect(vueFireAuthServer).toHaveBeenCalledWith(firebaseApp, vueApp, null)
  })

  it('passes null to VueFireAuthServer on anonymous requests even if auth has a stale user', async () => {
    const staleUser = { uid: 'stale-uid' }
    const firebaseApp = { name: '[DEFAULT]' }
    const vueApp = { id: 'vue-app-anon' }
    const nuxtApp: Record<string, any> = {
      $firebaseApp: firebaseApp,
      $firebaseAdminApp: {},
      $firebaseAuth: { currentUser: staleUser },
      vueApp,
      payload: {},
      [DECODED_ID_TOKEN_SYMBOL as unknown as string]: null,
    }

    await (authenticateUserPlugin as (app: unknown) => Promise<void>)(nuxtApp)

    expect(setResponseHeader).not.toHaveBeenCalled()
    expect(nuxtApp.payload.vuefireUser).toBeUndefined()
    expect(vueFireAuthServer).toHaveBeenCalledWith(firebaseApp, vueApp, null)
  })
})
