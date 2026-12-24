import { type FirebaseApp, getApp } from 'firebase/app'
import type { Auth } from 'firebase/auth'
import { createSSRApp } from 'vue'
import * as core from 'vuefire'
import { afterEach, expect, it, onTestFinished, vi } from 'vitest'
import { DECODED_ID_TOKEN_SYMBOL } from '../src/runtime/constants'
import { appCache } from '../src/runtime/app/lru-cache'
import appPlugin from '../src/runtime/app/plugin.server'
import authPlugin from '../src/runtime/auth/plugin.server'

const runtime = vi.hoisted(() => vi.fn())
vi.mock('#imports', () => ({
  defineNuxtPlugin: (plugin: unknown) => plugin,
  useRuntimeConfig: runtime,
}))

afterEach(() => {
  appCache.clear()
  vi.restoreAllMocks()
})

function request(
  authTenantId?: string,
  uid?: string,
  projectId = 'demo-one',
  authTime = 100
) {
  runtime.mockReturnValue({
    public: {
      vuefire: { config: { projectId, apiKey: 'demo-key' }, authTenantId },
    },
  })
  const nuxtApp = {
    vueApp: createSSRApp({}),
    runWithContext: <T>(fn: () => T) => fn(),
    hook: (_: string, cleanup: () => void) => onTestFinished(cleanup),
    payload: {},
    [DECODED_ID_TOKEN_SYMBOL]: uid && {
      uid,
      auth_time: authTime,
      firebase: { tenant: authTenantId },
    },
  }
  const installApp = appPlugin as (app: unknown) => {
    provide: { firebaseApp: FirebaseApp }
  }
  const installAuth = authPlugin as (app: unknown) => {
    provide: { firebaseAuth: Auth }
  }
  const { firebaseApp } = installApp(nuxtApp).provide
  return installAuth({ ...nuxtApp, $firebaseApp: firebaseApp }).provide
    .firebaseAuth
}

it('isolates cached users and guests across tenants', () => {
  const alpha = request('alpha', 'shared')
  const beta = request('beta', 'shared')
  const project = request(undefined, 'shared')
  const guest = request()
  const sessions = [
    alpha,
    beta,
    project,
    guest,
    request('alpha'),
    request('beta'),
    request('alpha', 'other'),
    request('alpha', 'shared', 'demo-two'),
  ]
  expect(new Set(sessions).size).toBe(sessions.length)
  expect(guest.app).toBe(getApp())
  expect(alpha.tenantId).toBe('alpha')
  expect(beta.tenantId).toBe('beta')
  expect(project.tenantId).toBeNull()
  expect(request('alpha', 'shared')).toBe(alpha)
})

it('separates tenant sign-ins for the same UID without splitting project sessions', () => {
  const first = request('alpha', 'shared', 'demo-one', 100)
  const later = request('alpha', 'shared', 'demo-one', 101)
  expect(later).not.toBe(first)
  expect(request('alpha', 'shared', 'demo-one', 100)).toBe(first)
  expect(request(undefined, 'shared', 'demo-one', 100)).toBe(
    request(undefined, 'shared', 'demo-one', 101)
  )
})

it('rejects a Core version that ignores the server tenant', () => {
  const init = core._VueFireAuthInit
  vi.spyOn(core, '_VueFireAuthInit').mockImplementationOnce(
    (firebaseApp, app, user, deps) => init(firebaseApp, app, user, deps)
  )
  expect(() => request('alpha')).toThrow(/Upgrade VueFire/)
})
