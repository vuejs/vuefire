import { beforeEach, expect, it, vi } from 'vitest'
import { decodeSessionCookie, ensureAdminApp } from 'vuefire/server'
import { DECODED_ID_TOKEN_SYMBOL } from '../src/runtime/constants'
import installAdmin from '../src/runtime/admin/plugin.server'
import readSession from '../src/runtime/auth/plugin-user-token.server'

const runtime = vi.hoisted(() => ({
  admin: {} as { projectId?: string },
  event: { context: {} as Record<string, unknown> },
  cookie: vi.fn<() => string | undefined>(),
}))

const { auth, adminApp, verify, publicAuth, verifyTenant, authForTenant } =
  vi.hoisted(() => ({
    adminApp: { name: 'demo-admin', options: { projectId: 'demo-one' } },
    auth: { sessionCookie: true as boolean | { checkRevoked?: boolean } },
    publicAuth: {} as { tenantId?: string },
    verify: vi.fn(),
    verifyTenant: vi.fn(),
    authForTenant: vi.fn(),
  }))

vi.mock('#imports', () => ({
  defineNuxtPlugin: (plugin: unknown) => plugin,
  useRequestEvent: () => runtime.event,
  useRuntimeConfig: () => ({
    vuefire: { auth, admin: { options: runtime.admin } },
    public: {
      vuefire: { auth: publicAuth, config: { projectId: 'demo-one' } },
    },
  }),
}))
vi.mock('h3', () => ({ getCookie: runtime.cookie }))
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
  return {
    ...core,
    decodeSessionCookie: vi.fn(core.decodeSessionCookie),
    ensureAdminApp: vi.fn(() => adminApp),
  }
})

beforeEach(() => {
  vi.clearAllMocks()
  delete runtime.admin.projectId
  runtime.event.context = {}
  runtime.cookie.mockReturnValue('existing-session')
  verify.mockReset()
  verifyTenant.mockReset()
  authForTenant
    .mockReset()
    .mockReturnValue({ verifySessionCookie: verifyTenant })
  delete publicAuth.tenantId
  auth.sessionCookie = true
})

async function render() {
  const app = { [DECODED_ID_TOKEN_SYMBOL]: undefined }
  await (readSession as (app: unknown) => Promise<void>)(app)
  return app[DECODED_ID_TOKEN_SYMBOL]
}

it.each([undefined, 'existing-session'])(
  'preserves the independent Admin app on a runtime project mismatch (cookie: %s)',
  async (cookie) => {
    runtime.admin.projectId = 'another-project'
    runtime.cookie.mockReturnValue(cookie)
    const result = (installAdmin as () => unknown)()
    expect(await render()).toBeNull()
    expect(result).toEqual({ provide: { firebaseAdminApp: adminApp } })
    expect(runtime.event.context.firebaseApp).toBe(adminApp)
    expect(ensureAdminApp).toHaveBeenCalledExactlyOnceWith(runtime.admin)
    expect(decodeSessionCookie).not.toHaveBeenCalled()
  }
)

it('does not initialize a session verifier for a guest', async () => {
  runtime.cookie.mockReturnValue(undefined)
  expect(await render()).toBeNull()
  expect(ensureAdminApp).not.toHaveBeenCalled()
  expect(decodeSessionCookie).not.toHaveBeenCalled()
})

it('renders a guest when the platform Admin project differs from the web project', async () => {
  vi.mocked(ensureAdminApp, { partial: true }).mockReturnValueOnce({
    options: { projectId: 'platform-project' },
  })
  verify.mockResolvedValueOnce({ uid: 'shared' })
  expect(await render()).toBeNull()
  expect(decodeSessionCookie).not.toHaveBeenCalled()
})

it('uses the endpoint project for verification even with a runtime cookie override', async () => {
  auth.sessionCookie = false
  verify.mockResolvedValueOnce({ uid: 'active', aud: 'demo-one' })
  expect(await render()).toEqual({ uid: 'active', aud: 'demo-one' })
  expect(ensureAdminApp).toHaveBeenCalledExactlyOnceWith(runtime.admin)
  expect(decodeSessionCookie).toHaveBeenLastCalledWith(
    'existing-session',
    adminApp,
    true,
    undefined
  )
})

it.each([true, false])(
  'verifies cookies in the configured tenant with checkRevoked=%s',
  async (checkRevoked) => {
    publicAuth.tenantId = 'tenant-a'
    auth.sessionCookie = { checkRevoked }
    const claims = {
      uid: 'shared',
      aud: 'demo-one',
      firebase: { tenant: 'tenant-a' },
    }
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
      aud: 'demo-one',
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

it('rejects a verified session for a project inferred from different credentials', async () => {
  vi.mocked(ensureAdminApp, { partial: true }).mockReturnValueOnce({
    options: {},
  })
  verify.mockResolvedValueOnce({ uid: 'shared', aud: 'other' })
  expect(await render()).toBeNull()
})

it.each([
  [true, true],
  [{}, true],
  [{ checkRevoked: true }, true],
  [{ checkRevoked: false }, false],
] as const)(
  'verifies an existing SSR cookie with %j',
  async (options, expected) => {
    auth.sessionCookie = options
    verify.mockResolvedValueOnce({ uid: 'active', aud: 'demo-one' })
    expect(await render()).toEqual({ uid: 'active', aud: 'demo-one' })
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
    .mockResolvedValueOnce({ uid: 'active', aud: 'demo-one' })
    .mockRejectedValueOnce({ code })
  expect(await render()).toEqual({ uid: 'active', aud: 'demo-one' })
  expect(await render()).toBeNull()
  expect(verify).toHaveBeenLastCalledWith('existing-session', true)
})
