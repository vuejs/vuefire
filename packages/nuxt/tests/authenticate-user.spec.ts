import { beforeEach, describe, expect, it, vi } from 'vitest'
import authenticateUserPlugin from '../src/runtime/auth/plugin-authenticate-user.server'
import { DECODED_ID_TOKEN_SYMBOL, UserSymbol } from '../src/runtime/constants'
import { logger } from '../src/runtime/logging'

const {
  getAdminAuth,
  authForTenant,
  getTenantUser,
  tenantCustomToken,
  createCustomToken,
  getAdditionalUserInfo,
  signInWithCustomToken,
  setResponseHeader,
  vueFireAuthServer,
  requestEvent,
} = vi.hoisted(() => {
  const createCustomToken = vi.fn(async (uid: string) => `custom-${uid}`)
  const tenantCustomToken = vi.fn(async (uid: string) => `tenant-${uid}`)
  const getTenantUser = vi.fn()
  const authForTenant = vi.fn(() => ({
    createCustomToken: tenantCustomToken,
    getUser: getTenantUser,
  }))
  return {
    authForTenant,
    getTenantUser,
    tenantCustomToken,
    // like firebase-admin: without an app, getAuth() falls back to the default app and throws if there is none
    getAdminAuth: vi.fn((app?: unknown) => {
      if (!app) throw new Error('The default Firebase app does not exist.')
      return { createCustomToken, tenantManager: () => ({ authForTenant }) }
    }),
    createCustomToken,
    getAdditionalUserInfo: vi.fn(() => ({ isNewUser: false })),
    signInWithCustomToken: vi.fn(),
    setResponseHeader: vi.fn(),
    vueFireAuthServer: vi.fn(),
    requestEvent: { context: {} as Record<string, unknown> },
  }
})

vi.mock('#imports', () => ({
  defineNuxtPlugin: (fn: unknown) => fn,
  useRequestEvent: () => requestEvent,
}))
vi.mock('firebase-admin/auth', () => ({
  getAuth: getAdminAuth,
}))
vi.mock('firebase/auth', () => ({
  getAdditionalUserInfo,
  signInWithCustomToken,
}))
vi.mock('h3', () => ({
  setResponseHeader,
}))
vi.mock('vuefire/server', () => ({
  VueFireAuthServer: vueFireAuthServer,
}))

describe('plugin-authenticate-user.server', () => {
  beforeEach(() => {
    authForTenant.mockClear()
    getTenantUser.mockReset()
    tenantCustomToken.mockClear()
    getAdminAuth.mockClear()
    createCustomToken.mockClear()
    getAdditionalUserInfo.mockReset()
    signInWithCustomToken.mockReset()
    setResponseHeader.mockClear()
    vueFireAuthServer.mockClear()
    requestEvent.context = {}
  })

  it.each([
    new Date(99_000).toUTCString(),
    new Date(100_999).toISOString(),
    undefined,
    'invalid',
  ])(
    'signs in a verified tenant user without a second lookup (creationTime: %s)',
    async (creationTime) => {
      const user = {
        uid: 'active',
        tenantId: 'alpha',
        metadata: { creationTime },
      }
      const auth = {
        tenantId: 'alpha',
        currentUser: null as typeof user | null,
      }
      signInWithCustomToken.mockImplementationOnce(async () => {
        auth.currentUser = user
        return { user }
      })
      const app = {
        $config: {
          vuefire: { auth: { sessionCookie: { checkRevoked: false } } },
        },
        $firebaseApp: {},
        $firebaseAdminApp: {},
        $firebaseAuth: auth,
        vueApp: {},
        payload: {},
        [DECODED_ID_TOKEN_SYMBOL]: {
          uid: 'active',
          auth_time: 100,
          firebase: { tenant: 'alpha' },
        },
      }
      await (authenticateUserPlugin as (app: unknown) => Promise<void>)(app)
      expect(authForTenant).toHaveBeenCalledWith('alpha')
      expect(getTenantUser).not.toHaveBeenCalled()
      expect(tenantCustomToken).toHaveBeenCalledWith('active')
      expect(signInWithCustomToken).toHaveBeenCalledWith(auth, 'tenant-active')
      expect(requestEvent.context.user).toBe(user)
    }
  )

  it.each([false, true])(
    'rejects a tenant account recreated during sign-in (user replaced: %s)',
    async (replaced) => {
      const user = { uid: 'gone', tenantId: 'alpha' }
      const current = replaced ? { ...user } : user
      const auth = {
        tenantId: 'alpha',
        currentUser: null as typeof user | null,
        signOut: vi.fn(async () => {
          auth.currentUser = null
        }),
      }
      const credential = { user }
      signInWithCustomToken.mockImplementationOnce(async () => {
        auth.currentUser = current
        return credential
      })
      getAdditionalUserInfo.mockReturnValueOnce({ isNewUser: true })
      const app = {
        $firebaseApp: {},
        $firebaseAdminApp: {},
        $firebaseAuth: auth,
        vueApp: {},
        payload: {},
        [DECODED_ID_TOKEN_SYMBOL]: {
          uid: 'gone',
          firebase: { tenant: 'alpha' },
        },
      }
      await (authenticateUserPlugin as (app: unknown) => Promise<void>)(app)
      expect(getAdditionalUserInfo).toHaveBeenCalledWith(credential)
      expect(auth.signOut).toHaveBeenCalledTimes(replaced ? 0 : 1)
      expect(auth.currentUser).toBe(replaced ? current : null)
      expect(requestEvent.context.user).toBeUndefined()
      expect(app.payload).toEqual({})
      expect(vueFireAuthServer).toHaveBeenCalledWith(
        app.$firebaseApp,
        app.vueApp,
        null
      )
    }
  )

  it('rejects both overlapping and delayed requests for a recreated tenant account', async () => {
    const user = {
      uid: 'gone',
      tenantId: 'alpha',
      metadata: { creationTime: new Date(101_000).toUTCString() },
    }
    const installed = Promise.withResolvers<undefined>()
    const cleanup = Promise.withResolvers<undefined>()
    const auth = {
      tenantId: 'alpha',
      currentUser: null as typeof user | null,
      async signOut() {
        installed.resolve(undefined)
        await cleanup.promise
        auth.currentUser = null
      },
    }
    signInWithCustomToken.mockImplementation(async () => {
      auth.currentUser = user
      return { user }
    })
    getAdditionalUserInfo.mockReturnValueOnce({ isNewUser: true })
    const render = () =>
      (authenticateUserPlugin as (app: unknown) => Promise<void>)({
        $firebaseApp: {},
        $firebaseAdminApp: {},
        $firebaseAuth: auth,
        vueApp: {},
        payload: {},
        [DECODED_ID_TOKEN_SYMBOL]: {
          uid: user.uid,
          auth_time: 100,
          firebase: { tenant: 'alpha' },
        },
      })
    const first = render()
    await installed.promise
    const second = render()
    cleanup.resolve(undefined)
    await Promise.all([first, second])
    expect(signInWithCustomToken).toHaveBeenCalledTimes(1)
    expect(requestEvent.context.user).toBeUndefined()
    expect(vueFireAuthServer.mock.calls.map((call) => call[2])).toEqual([
      null,
      null,
    ])
    // This request verified the old cookie before deletion but signs in after rollback.
    getAdditionalUserInfo.mockReturnValueOnce({ isNewUser: false })
    await render()
    expect(signInWithCustomToken).toHaveBeenCalledTimes(2)
    expect(auth.currentUser).toBeNull()
    expect(requestEvent.context.user).toBeUndefined()
    expect(vueFireAuthServer.mock.lastCall![2]).toBeNull()
  })

  it.each(['alpha', 'beta'])(
    'checks the tenant after reauthenticating a cached UID as %s',
    async (tenantId) => {
      const auth = {
        tenantId: 'alpha',
        currentUser: { uid: 'shared', tenantId: 'beta' },
      }
      const app = {
        $config: { vuefire: { auth: { sessionCookie: true } } },
        $firebaseApp: {},
        $firebaseAdminApp: {},
        $firebaseAuth: auth,
        vueApp: {},
        payload: {},
        [DECODED_ID_TOKEN_SYMBOL]: {
          uid: 'shared',
          firebase: { tenant: 'alpha' },
        },
      }
      signInWithCustomToken.mockImplementationOnce(async () => {
        auth.currentUser = { uid: 'shared', tenantId }
        return { user: auth.currentUser }
      })
      await (authenticateUserPlugin as (app: unknown) => Promise<void>)(app)
      expect(authForTenant).toHaveBeenCalledWith('alpha')
      expect(getTenantUser).not.toHaveBeenCalled()
      expect(tenantCustomToken).toHaveBeenCalledWith('shared')
      expect(createCustomToken).not.toHaveBeenCalled()
      if (tenantId === 'alpha') {
        expect(requestEvent.context.user).toBe(auth.currentUser)
        expect(app.payload).toMatchObject({ vuefireUser: auth.currentUser })
      } else {
        expect(requestEvent.context.user).toBeUndefined()
        expect(app.payload).toEqual({})
        expect(vueFireAuthServer).toHaveBeenCalledWith(
          app.$firebaseApp,
          app.vueApp,
          null
        )
      }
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
