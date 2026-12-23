import { beforeEach, expect, it, vi } from 'vitest'
import { decodeSessionCookie } from 'vuefire/server'
import { DECODED_ID_TOKEN_SYMBOL } from '../src/runtime/constants'
import readSession from '../src/runtime/auth/plugin-user-token.server'

const { auth, verify, publicAuth, verifyTenant, authForTenant } = vi.hoisted(
  () => ({
    auth: { sessionCookie: true as boolean | { checkRevoked?: boolean } },
    publicAuth: {} as { tenantId?: string },
    verify: vi.fn(),
    verifyTenant: vi.fn(),
    authForTenant: vi.fn(),
  })
)

vi.mock('#imports', () => ({
  defineNuxtPlugin: (plugin: unknown) => plugin,
  useRequestEvent: () => ({}),
  useRuntimeConfig: () => ({
    vuefire: { auth },
    public: { vuefire: { auth: publicAuth } },
  }),
}))
vi.mock('h3', () => ({ getCookie: () => 'existing-session' }))
vi.mock('firebase-admin/auth', () => ({
  getAuth: () => ({
    verifySessionCookie: verify,
    tenantManager: () => ({ authForTenant }),
  }),
}))
vi.mock('../../../src/server/logging', () => ({
  logger: { debug: vi.fn(), warn: vi.fn() },
}))
vi.mock('vuefire/server', async () => {
  const core = await import('../../../src/server/auth')
  return { ...core, decodeSessionCookie: vi.fn(core.decodeSessionCookie) }
})

beforeEach(() => {
  verify.mockReset()
  verifyTenant.mockReset()
  authForTenant
    .mockReset()
    .mockReturnValue({ verifySessionCookie: verifyTenant })
  delete publicAuth.tenantId
  auth.sessionCookie = true
})

async function render() {
  const app = { $firebaseAdminApp: {}, [DECODED_ID_TOKEN_SYMBOL]: undefined }
  await (readSession as (app: unknown) => Promise<void>)(app)
  return app[DECODED_ID_TOKEN_SYMBOL]
}

it.each([true, false])(
  'verifies cookies in the configured tenant with checkRevoked=%s',
  async (checkRevoked) => {
    publicAuth.tenantId = 'tenant-a'
    auth.sessionCookie = { checkRevoked }
    const claims = { uid: 'shared', firebase: { tenant: 'tenant-a' } }
    verifyTenant
      .mockResolvedValueOnce(claims)
      .mockRejectedValueOnce({ code: 'auth/session-cookie-revoked' })
    expect(await render()).toEqual(claims)
    expect(await render()).toBeNull()
    expect(authForTenant).toHaveBeenCalledWith('tenant-a')
    expect(verifyTenant).toHaveBeenCalledWith('existing-session', checkRevoked)
    expect(verify).not.toHaveBeenCalled()
  }
)

it.each([undefined, 'tenant-a'])(
  'rejects a foreign session even when an older Core decoder returns it for %s',
  async (tenantId) => {
    publicAuth.tenantId = tenantId
    vi.mocked(decodeSessionCookie, { partial: true }).mockResolvedValueOnce({
      uid: 'shared',
      firebase: {
        tenant: 'tenant-b',
        identities: {},
        sign_in_provider: 'password',
      },
    })
    expect(await render()).toBeNull()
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
