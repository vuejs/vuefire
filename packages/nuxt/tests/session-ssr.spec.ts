import { beforeEach, expect, it, vi } from 'vitest'
import { DECODED_ID_TOKEN_SYMBOL } from '../src/runtime/constants'
import readSession from '../src/runtime/auth/plugin-user-token.server'

const { auth, verify, publicConfig, verifyTenant } = vi.hoisted(() => ({
  publicConfig: {} as { authTenantId?: string; config?: { projectId: string } },
  verifyTenant: vi.fn(),
  auth: { sessionCookie: true as boolean | { checkRevoked?: boolean } },
  verify: vi.fn(),
}))

vi.mock('#imports', () => ({
  defineNuxtPlugin: (plugin: unknown) => plugin,
  useRequestEvent: () => ({}),
  useRuntimeConfig: () => ({
    public: { vuefire: publicConfig },
    vuefire: { auth },
  }),
}))
vi.mock('h3', () => ({ getCookie: () => 'existing-session' }))
vi.mock('firebase-admin/auth', () => ({
  getAuth: () => ({
    verifySessionCookie: verify,
    tenantManager: () => ({
      authForTenant: () => ({ verifySessionCookie: verifyTenant }),
    }),
  }),
}))
vi.mock('../../../src/server/logging', () => ({
  logger: { debug: vi.fn(), warn: vi.fn() },
}))
vi.mock('vuefire/server', () => import('../../../src/server/auth'))

beforeEach(() => {
  verify.mockReset()
  verifyTenant.mockReset()
  delete publicConfig.authTenantId
  delete publicConfig.config
  auth.sessionCookie = true
})

async function render() {
  const app = { $firebaseAdminApp: {}, [DECODED_ID_TOKEN_SYMBOL]: undefined }
  await (readSession as (app: unknown) => Promise<void>)(app)
  return app[DECODED_ID_TOKEN_SYMBOL]
}

it.each([true, false])(
  'checks tenant session revocation even with checkRevoked=%s',
  async (checkRevoked) => {
    publicConfig.authTenantId = 'alpha'
    publicConfig.config = { projectId: 'demo-vuefire' }
    auth.sessionCookie = { checkRevoked }
    const claims = {
      uid: 'shared',
      aud: 'demo-vuefire',
      firebase: { tenant: 'alpha' },
    }
    verifyTenant
      .mockResolvedValueOnce(claims)
      .mockResolvedValueOnce({ ...claims, aud: 'other' })
      .mockResolvedValueOnce({ ...claims, firebase: { tenant: 'beta' } })
    expect(await render()).toEqual(claims)
    expect(verifyTenant).toHaveBeenCalledWith('existing-session', true)
    expect(await render()).toBeNull()
    expect(await render()).toBeNull()
    expect(verify).not.toHaveBeenCalled()
  }
)

it.each(['auth/session-cookie-revoked', 'auth/user-not-found'])(
  'discards a previously valid tenant session after %s',
  async (code) => {
    publicConfig.authTenantId = 'alpha'
    auth.sessionCookie = { checkRevoked: false }
    const claims = { uid: 'shared', firebase: { tenant: 'alpha' } }
    verifyTenant.mockResolvedValueOnce(claims).mockRejectedValueOnce({ code })
    expect(await render()).toEqual(claims)
    expect(await render()).toBeNull()
    expect(verifyTenant).toHaveBeenLastCalledWith('existing-session', true)
  }
)

it.each([
  [true, true],
  [{}, true],
  [{ checkRevoked: true }, true],
  [{ checkRevoked: false }, false],
] as const)(
  'verifies an existing SSR cookie with %j',
  async (options, expected) => {
    auth.sessionCookie = options
    verify.mockResolvedValueOnce({ uid: 'active' })
    expect(await render()).toEqual({ uid: 'active' })
    expect(verify).toHaveBeenCalledWith('existing-session', expected)
  }
)

it.each([
  'auth/session-cookie-revoked',
  'auth/user-disabled',
  'auth/user-not-found',
  'auth/session-cookie-expired',
  'auth/internal-error',
])('does not reuse the previous SSR identity after %s', async (code) => {
  verify
    .mockResolvedValueOnce({ uid: 'active' })
    .mockRejectedValueOnce({ code })
  expect(await render()).toEqual({ uid: 'active' })
  expect(await render()).toBeNull()
  expect(verify).toHaveBeenLastCalledWith('existing-session', true)
})
