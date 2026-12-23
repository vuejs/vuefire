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
  projectId: string,
  tenantId?: string,
  uid?: string,
  claimedTenant = tenantId
) {
  runtime.mockReturnValue({
    public: {
      vuefire: {
        config: { projectId, apiKey: 'demo-key' },
        auth: { tenantId },
      },
    },
  })
  const nuxtApp = {
    vueApp: createSSRApp({}),
    runWithContext: <T>(fn: () => T) => fn(),
    hook: (_: string, cleanup: () => void) => onTestFinished(cleanup),
    payload: {},
    [DECODED_ID_TOKEN_SYMBOL]: uid && {
      uid,
      firebase: { tenant: claimedTenant },
    },
  }
  const installApp = appPlugin as (app: unknown) => {
    provide: { firebaseApp: FirebaseApp }
  }
  const installAuth = authPlugin as (app: unknown) => {
    provide: { firebaseAuth: Auth }
  }
  const { firebaseApp } = installApp(nuxtApp).provide
  const { firebaseAuth } = installAuth({
    ...nuxtApp,
    $firebaseApp: firebaseApp,
  }).provide
  return { firebaseApp, firebaseAuth }
}

it('isolates the same UID across projects and tenants and reuses matching sessions', () => {
  const alpha = request('demo-one', 'alpha', 'shared')
  const beta = request('demo-one', 'beta', 'shared')
  const project = request('demo-one', undefined, 'shared')
  const other = request('demo-two', 'alpha', 'shared')
  const sibling = request('demo-one', 'alpha', 'other')
  const sessions = [alpha, beta, project, other, sibling]
  expect(new Set(sessions.map((s) => s.firebaseApp.name)).size).toBe(
    sessions.length
  )
  expect(alpha.firebaseAuth.tenantId).toBe('alpha')
  expect(beta.firebaseAuth.tenantId).toBe('beta')
  expect(project.firebaseAuth.tenantId).toBeNull()
  expect(request('demo-one', 'alpha', 'shared').firebaseAuth).toBe(
    alpha.firebaseAuth
  )
})

it('isolates guests across projects and tenants, including rejected sessions', () => {
  const guest = request('demo-one')
  const alpha = request('demo-one', 'alpha')
  const beta = request('demo-one', 'beta')
  const other = request('demo-two')
  const signedIn = request('demo-one', 'alpha', 'shared')
  expect(guest.firebaseApp).toBe(getApp())
  expect(guest.firebaseApp).not.toBe(other.firebaseApp)
  expect(alpha.firebaseApp).not.toBe(guest.firebaseApp)
  expect(alpha.firebaseApp).not.toBe(beta.firebaseApp)
  expect(alpha.firebaseApp).not.toBe(signedIn.firebaseApp)
  expect(request('demo-one', 'alpha', 'shared', 'beta').firebaseApp).toBe(
    alpha.firebaseApp
  )
})

it('rejects an invalid tenant before installing an SDK app', () => {
  expect(() => request('demo-one', '')).toThrow(/tenantId/)
  expect(appCache.size).toBe(0)
})

it('rejects a Core version that ignores the server tenant', () => {
  const init = core._VueFireAuthInit
  vi.spyOn(core, '_VueFireAuthInit').mockImplementationOnce(
    (firebaseApp, app, user, deps) => init(firebaseApp, app, user, deps)
  )
  expect(() => request('demo-one', 'alpha')).toThrow(/VueFire 3\.5/)
})
