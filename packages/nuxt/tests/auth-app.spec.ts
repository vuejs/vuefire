import { execFileSync } from 'node:child_process'
import { EventEmitter } from 'node:events'
import * as nodeModule from 'node:module'
import { fileURLToPath } from 'node:url'
import { type FirebaseApp, getApp } from 'firebase/app'
import type { Auth } from 'firebase/auth'
import { createHooks } from 'hookable'
import { createSSRApp } from 'vue'
import * as core from 'vuefire'
import { afterEach, expect, it, onTestFinished, vi } from 'vitest'
import { DECODED_ID_TOKEN_SYMBOL } from '../src/runtime/constants'
import { appCache, LRU_MAX_INSTANCES } from '../src/runtime/app/lru-cache'
import authPlugin from '../src/runtime/auth/plugin.server'

const runtime = vi.hoisted(() => vi.fn())
vi.mock('#imports', () => ({
  defineNuxtPlugin: (plugin: unknown) => plugin,
  useRuntimeConfig: runtime,
}))

// Capture the real cleanup callback without depending on GC timing.
const collect = new WeakMap<object, () => void>()
vi.stubGlobal(
  'FinalizationRegistry',
  class<T> extends FinalizationRegistry<T> {
    constructor(private readonly cleanup: (value: T) => void) {
      super(cleanup)
    }
    override register(target: object, value: T, token?: object) {
      super.register(target, value, token)
      collect.set(target, () => this.cleanup(value))
    }
  }
)
const { default: appPlugin } = await import(
  '../src/runtime/app/plugin.server'
).finally(() => vi.unstubAllGlobals())

afterEach(() => {
  appCache.clear()
  vi.restoreAllMocks()
})

function request(...args: Parameters<typeof startRequest>) {
  return startRequest(...args).auth
}

function startRequest(
  authTenantId?: string,
  uid?: string,
  projectId = 'demo-one',
  authTime = 100,
  res?: EventEmitter
) {
  runtime.mockReturnValue({
    public: {
      vuefire: { config: { projectId, apiKey: 'demo-key' }, authTenantId },
    },
  })
  const hooks = createHooks()
  onTestFinished(() => hooks.callHook('app:rendered'))
  const nuxtApp = {
    vueApp: createSSRApp({}),
    runWithContext: <T>(fn: () => T) => fn(),
    hook: hooks.hook,
    hooks,
    ssrContext: { event: { node: { res } } },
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
  const { firebaseAuth } = installAuth({
    ...nuxtApp,
    $firebaseApp: firebaseApp,
  }).provide
  return { auth: firebaseAuth, hooks, nuxtApp }
}

it('keeps an evicted app until its last concurrent render finishes', async () => {
  const res = Object.assign(new EventEmitter(), { writableFinished: false })
  const first = startRequest('alpha', 'shared')
  const second = startRequest('alpha', 'shared', 'demo-one', 100, res)
  const { app } = first.auth
  const { name } = app
  expect(second.auth.app).toBe(app)

  for (let i = 0; i < LRU_MAX_INSTANCES; i++) {
    request('alpha', `other-${i}`)
  }
  expect(getApp(name)).toBe(app)
  const replacement = request('alpha', 'shared').app
  expect(replacement).not.toBe(app)

  await first.hooks.callHook('app:redirected')
  await first.hooks.callHook('app:rendered')
  expect(getApp(name)).toBe(app)
  await second.hooks.callHook('app:error', new Error('render failed'))
  expect(getApp(name)).toBe(app)
  res.writableFinished = true
  res.emit('close')
  expect(getApp(name)).toBe(app)
  await second.hooks.callHook('app:rendered')
  expect(() => getApp(name)).toThrow(/app\/no-app/)
  expect(getApp(replacement.name)).toBe(replacement)
})

it('releases an abandoned stream when Nuxt skips its final hooks', () => {
  const { auth, nuxtApp } = startRequest('alpha', 'user')
  const { name } = auth.app
  appCache.clear()
  expect(getApp(name)).toBe(auth.app)
  collect.get(nuxtApp)?.()
  expect(() => getApp(name)).toThrow(/app\/no-app/)
})

// The child loads dist. After source changes, run these from the repo root:
// pnpm run build
// pnpm -C packages/nuxt run build
// pnpm exec vitest run packages/nuxt/tests/auth-app.spec.ts
it.skipIf(typeof nodeModule.registerHooks !== 'function')(
  'allows an abandoned render to be collected while another stays active',
  () => {
    const fixture = new URL('./fixtures/ssr-app-gc.mjs', import.meta.url)
    execFileSync(process.execPath, ['--expose-gc', fileURLToPath(fixture)], {
      timeout: 10_000,
    })
  }
)

it('disposes evicted apps without FinalizationRegistry support', async () => {
  vi.resetModules()
  const { appCache: cache } = await import('../src/runtime/app/lru-cache')
  vi.stubGlobal('FinalizationRegistry', undefined)
  const { default: plugin } = await import(
    '../src/runtime/app/plugin.server'
  ).finally(() => vi.unstubAllGlobals())
  runtime.mockReturnValue({
    public: { vuefire: { config: { projectId: 'demo-one' } } },
  })
  const hooks = createHooks()
  const install = plugin as (app: unknown) => {
    provide: { firebaseApp: FirebaseApp }
  }
  const { firebaseApp } = install({
    vueApp: createSSRApp({}),
    runWithContext: <T>(fn: () => T) => fn(),
    hook: hooks.hook,
    hooks,
  }).provide
  expect(getApp()).toBe(firebaseApp)
  cache.clear()
  expect(() => getApp()).toThrow(/app\/no-app/)
  await hooks.callHook('app:rendered')
})

it('keeps rendering after an early response close', async () => {
  const res = Object.assign(new EventEmitter(), { closed: false })
  const { auth, hooks } = startRequest(undefined, 'user', 'demo-one', 100, res)
  const { name } = auth.app
  appCache.clear()
  res.closed = true
  res.emit('close')
  await hooks.callHook('app:error', new Error('render failed'))
  hooks.hookOnce('app:rendered', () => {
    expect(getApp(name)).toBe(auth.app)
  })
  await hooks.callHook('app:rendered')
  expect(() => getApp(name)).toThrow(/app\/no-app/)
})

it('keeps a guest app cached when another request reacquires it', async () => {
  const first = startRequest()
  const { app } = first.auth
  appCache.clear()
  const second = startRequest()
  expect(second.auth.app).toBe(app)
  await first.hooks.callHook('app:rendered')
  await second.hooks.callHook('app:error', new Error('render failed'))
  await second.hooks.callHook('app:rendered')
  expect(getApp()).toBe(app)
  appCache.clear()
  expect(() => getApp()).toThrow(/app\/no-app/)
})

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
