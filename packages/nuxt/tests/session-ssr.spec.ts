import { beforeEach, expect, it, vi } from 'vitest'
import { DECODED_ID_TOKEN_SYMBOL } from '../src/runtime/constants'
import readSession from '../src/runtime/auth/plugin-user-token.server'

const { auth, verify } = vi.hoisted(() => ({
  auth: { sessionCookie: true as boolean | { checkRevoked?: boolean } },
  verify: vi.fn(),
}))

vi.mock('#imports', () => ({
  defineNuxtPlugin: (plugin: unknown) => plugin,
  useRequestEvent: () => ({}),
  useRuntimeConfig: () => ({ vuefire: { auth } }),
}))
vi.mock('h3', () => ({ getCookie: () => 'existing-session' }))
vi.mock('firebase-admin/auth', () => ({
  getAuth: () => ({ verifySessionCookie: verify }),
}))
vi.mock('../../../src/server/logging', () => ({
  logger: { debug: vi.fn(), error: vi.fn(), info: vi.fn() },
}))
vi.mock('vuefire/server', () => import('../../../src/server/auth'))

beforeEach(() => {
  verify.mockReset()
  auth.sessionCookie = true
})

async function render() {
  const app = { $firebaseAdminApp: {}, [DECODED_ID_TOKEN_SYMBOL]: undefined }
  await (readSession as (app: unknown) => Promise<void>)(app)
  return app[DECODED_ID_TOKEN_SYMBOL]
}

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
