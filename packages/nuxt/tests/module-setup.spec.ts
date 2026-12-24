import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  addPlugin,
  addPluginTemplate,
  addServerHandler,
  extendViteConfig,
} from '@nuxt/kit'
import type { Nuxt, ViteConfig } from '@nuxt/schema'
import { deleteApp, initializeApp } from 'firebase/app'
import { createHooks } from 'hookable'
import { createApp } from 'vue'
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import setup from '../src/module'

const warn = vi.hoisted(() => vi.fn())
vi.mock('node:module', { spy: true })
vi.mock('#imports', () => ({ defineNuxtPlugin: (plugin: unknown) => plugin }))
vi.mock('consola', () => ({
  consola: {
    withTag: () => ({ debug: vi.fn(), warn, info: vi.fn(), error: vi.fn() }),
  },
}))

vi.mock('@nuxt/kit', () => ({
  defineNuxtModule: (definition: { setup: unknown }) => definition.setup,
  createResolver: () => ({ resolve: (...parts: string[]) => parts.join('/') }),
  addImports: vi.fn(),
  addPlugin: vi.fn(),
  addPluginTemplate: vi.fn(),
  addServerHandler: vi.fn(),
  extendViteConfig: vi.fn(),
}))

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

type ModuleOptions = Parameters<typeof setup>[0]

async function run(
  options: Partial<ModuleOptions>,
  nuxtOptions: Record<string, unknown> = {}
) {
  vi.stubEnv('GOOGLE_APPLICATION_CREDENTIALS', undefined)
  const nuxt = {
    options: {
      ssr: true,
      runtimeConfig: { public: {} },
      rootDir: '/app',
      build: { transpile: [] },
      ...nuxtOptions,
    },
  } as unknown as Nuxt
  await setup(
    { config: { projectId: 'demo-vuefire' }, emulators: false, ...options },
    nuxt
  )
  const plugins = vi.mocked(addPlugin).mock.calls.map(([p]) => String(p))
  return { nuxt, plugins }
}

function renderTemplate(filename: string) {
  const call = vi
    .mocked(addPluginTemplate)
    .mock.calls.map(([template]) => template)
    .find(
      (template) =>
        typeof template === 'object' && template.filename === filename
    )
  if (!call || typeof call !== 'object' || !call.getContents) {
    throw new Error(`Missing template ${filename}`)
  }
  const { getContents } = call
  return (options: Record<string, unknown> = call.options!) =>
    String(getContents({ options } as any))
}

function viteHook() {
  const extend = vi.mocked(extendViteConfig).mock.calls[0]?.[0]
  if (!extend) throw new Error('Expected a Vite config hook')
  return extend
}

describe('module setup', () => {
  it.each([
    'https://example.com/mint',
    '//example.com/mint',
    '/mint?x=1',
    '/a/../mint',
    '/a/%2e%2e/mint',
    '/café',
    '/foo"bar',
    ['/mint'] as unknown as string,
  ])('rejects unsafe session endpoint %s', async (endpoint) => {
    await expect(
      run({ auth: { sessionCookie: { endpoint } }, useRole: true })
    ).rejects.toThrow('session cookie endpoint must be a same-origin path')
  })
  it.each(['/mint', '/mint/'])(
    'registers the configured session cookie endpoint %s',
    async (endpoint) => {
      await run({
        auth: { sessionCookie: { endpoint } },
        useRole: true,
      })
      expect(addServerHandler).toHaveBeenCalledWith(
        expect.objectContaining({ route: '/mint', method: 'post' })
      )
      const generated = renderTemplate('vuefire-mint-cookie.client.mjs')()
      expect(generated).toContain('export default defineNuxtPlugin(')
      expect(generated).toContain(`setupMintCookie(nuxtApp, "${endpoint}")`)
      const client = renderTemplate('vuefire-auth-plugin.client.mjs')()
      expect(client).toMatch(
        /captureRedirect\(firebaseApp\)[\s\S]*VueFireAuthWithDependencies\(\{/
      )
    }
  )

  it.each([undefined, true, false])(
    'registers the Firestore payload plugin unless explicitly disabled (firestorePayload=%s)',
    async (firestorePayload) => {
      const { plugins } = await run({ firestorePayload })
      expect(plugins.some((p) => p.endsWith('/payload-plugin'))).toBe(true)
      expect(plugins.some((p) => p.endsWith('/firestore-payload-plugin'))).toBe(
        firestorePayload !== false
      )
      const extend = viteHook()
      const config: ViteConfig = {}
      await extend(config)
      const plugin = expect.objectContaining({
        name: 'vuefire:firestore-ssr',
        apply: 'build',
      })
      if (firestorePayload !== false)
        expect(config.plugins).toContainEqual(plugin)
      else expect(config.plugins).not.toContainEqual(plugin)
    }
  )

  it.each(['ERR_PACKAGE_PATH_NOT_EXPORTED', 'MODULE_NOT_FOUND', 'EACCES'])(
    'handles %s when resolving the optional VueFire Vite entry',
    async (code) => {
      const { plugins } = await run({})
      const extend = viteHook()
      const config: ViteConfig = {}
      const require = createRequire(import.meta.url)
      const error = Object.assign(new Error(code), { code })
      const resolve = vi.spyOn(require, 'resolve').mockImplementation(() => {
        throw error
      })
      vi.mocked(createRequire).mockReturnValueOnce(require)

      if (code === 'EACCES') {
        await expect(async () => extend(config)).rejects.toBe(error)
      } else {
        await extend(config)
        expect(config.plugins).not.toContainEqual(
          expect.objectContaining({ name: 'vuefire:firestore-ssr' })
        )
        expect(plugins).toContainEqual(
          expect.stringMatching(/\/firestore-payload-plugin$/)
        )
      }
      expect(resolve).toHaveBeenCalledWith('vuefire/vite')
    }
  )

  it('keeps the auth plugin and middleware on one VueFire instance with a cold Vite cache', async () => {
    await run({ auth: true })
    const config: ViteConfig = {}
    const extend = viteHook()
    await extend(config)
    expect(config.resolve?.dedupe).toContain('vuefire')
    expect(config.optimizeDeps?.exclude).toContain('vuefire')
  })

  it('runs isolated Database imports through the Vite resolver in dev', async () => {
    const rootDir = mkdtempSync(join(tmpdir(), 'vuefire-dev-'))
    onTestFinished(() => rmSync(rootDir, { recursive: true, force: true }))
    const modules = join(rootDir, 'node_modules')
    const sdk = join(modules, 'firebase')
    const database = join(modules, '@firebase/database')
    const app = join(sdk, 'node_modules/@firebase/app')
    mkdirSync(database, { recursive: true })
    mkdirSync(app, { recursive: true })
    writeFileSync(join(database, 'package.json'), '{}')
    writeFileSync(join(app, 'index.js'), '')
    writeFileSync(join(sdk, 'app.js'), '')

    const { nuxt } = await run({}, { rootDir, dev: true })
    expect(nuxt.options.build.transpile).toEqual(
      expect.arrayContaining(['firebase/database', '@firebase/database'])
    )
  })

  it('preserves existing Vite settings and layer deduplication', async () => {
    await run({ auth: true })
    const config = {
      resolve: { dedupe: ['custom'] },
      optimizeDeps: { exclude: ['other', 'vuefire'], include: ['custom'] },
    }
    const extend = viteHook()
    await extend(config)
    expect(config.resolve.dedupe).toEqual(
      expect.arrayContaining(['custom', 'vuefire', 'firebase/auth'])
    )
    expect(config.optimizeDeps.include).toEqual(['custom'])
    expect(config.optimizeDeps.exclude).toEqual(
      expect.arrayContaining(['other', 'firebase/auth', 'firebase-admin/app'])
    )
    expect(
      config.optimizeDeps.exclude.filter((id) => id === 'vuefire')
    ).toHaveLength(1)
  })

  it('requires the Firebase config', async () => {
    await expect(
      setup({ emulators: false } as ModuleOptions, {} as Nuxt)
    ).rejects.toThrow('Missing firebase config')
  })

  it.each([
    [true, true],
    [{ sessionCookie: false }, true],
    [{ enabled: false }, false],
    [false, false],
  ] as const)('resolves auth=%j to enabled=%s', async (auth, enabled) => {
    const { plugins } = await run({ auth })
    expect(plugins.some((p) => p.endsWith('auth/plugin.server'))).toBe(enabled)
  })

  it.each([
    ['account.json', '/app/account.json'],
    ['{"private_key":"inline"}', '{"private_key":"inline"}'],
  ])(
    'resolves the credential path %s from the root',
    async (value, expected) => {
      vi.stubEnv('GOOGLE_APPLICATION_CREDENTIALS', value)
      vi.stubEnv('FIREBASE_APPCHECK_DEBUG_TOKEN', undefined)
      await setup({ config: { projectId: 'demo-vuefire' }, emulators: false }, {
        options: {
          ssr: true,
          runtimeConfig: { public: {} },
          rootDir: '/app',
          build: { transpile: [] },
        },
      } as unknown as Nuxt)
      expect(process.env.GOOGLE_APPLICATION_CREDENTIALS).toBe(expected)
    }
  )

  it('warns when SSR and auth run without Admin credentials', async () => {
    await run({ auth: true })
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('You activated both SSR and auth')
    )
  })

  it('warns that admin options are unused without SSR', async () => {
    await run({ admin: { options: {} } }, { ssr: false })
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('The "admin" option is only used during SSR')
    )
  })

  it.each([true, false])(
    'keeps the Admin plugin independent of sessionCookie=%s',
    async (sessionCookie) => {
      const { plugins } = await run(
        { auth: { sessionCookie }, useRole: true },
        {
          runtimeConfig: {
            public: {},
            vuefire: { auth: { sessionCookie: !sessionCookie } },
          },
        }
      )
      expect(plugins.some((p) => p.endsWith('admin/plugin.server'))).toBe(true)
      expect(
        plugins.some((p) => p.endsWith('auth/plugin-user-token.server'))
      ).toBe(sessionCookie)
      expect(addServerHandler).toHaveBeenCalledTimes(sessionCookie ? 2 : 0)
    }
  )

  it.each([undefined, 'tenant-a'])(
    'allows deployment-time project overrides for sessions (tenant: %s)',
    async (tenantId) => {
      const { nuxt, plugins } = await run({
        auth: { tenantId, sessionCookie: true },
        admin: { options: { projectId: 'another-project' } },
        useRole: true,
      })
      expect(nuxt.options.runtimeConfig.public.vuefire?.config?.projectId).toBe(
        'demo-vuefire'
      )
      expect(
        nuxt.options.runtimeConfig.vuefire?.admin?.options?.projectId
      ).toBe('another-project')
      expect(
        plugins.some((p) => p.endsWith('auth/plugin-user-token.server'))
      ).toBe(true)
      expect(addServerHandler).toHaveBeenCalledWith({
        middleware: true,
        handler: expect.stringContaining('auth/scoped-logout'),
      })
    }
  )

  it('allows an independent Admin project without session cookies', async () => {
    const { plugins } = await run({
      auth: true,
      admin: { options: { projectId: 'another-project' } },
      useRole: true,
    })
    expect(plugins.some((p) => p.endsWith('admin/plugin.server'))).toBe(true)
    expect(addServerHandler).not.toHaveBeenCalled()
  })

  it('prefers the default export of jsonwebtoken without a Nitro config', async () => {
    const { nuxt } = await run({
      auth: { sessionCookie: true },
      useRole: true,
    })
    const { requireReturnsDefault } = (nuxt.options as any).nitro.commonJS
    expect(requireReturnsDefault('jsonwebtoken')).toBe('preferred')
    expect(requireReturnsDefault('other-module')).toBe('auto')
  })

  it('starts App Check before Auth restoration with session cookies', async () => {
    const { plugins } = await run({
      useRole: true,
      appCheck: { provider: 'ReCaptchaV3', key: 'demo' },
      auth: { sessionCookie: true },
    })
    const client = plugins.findIndex((p) =>
      p.endsWith('/app-check/plugin.client')
    )
    const auth = vi
      .mocked(addPluginTemplate)
      .mock.calls.findIndex(
        ([template]) =>
          typeof template === 'object' &&
          template.filename === 'vuefire-auth-plugin.client.mjs'
      )
    // Nuxt prepends each plugin, so later registration runs first.
    expect(
      vi.mocked(addPlugin).mock.invocationCallOrder[client]
    ).toBeGreaterThan(
      vi.mocked(addPluginTemplate).mock.invocationCallOrder[auth]!
    )
  })

  it('skips both App Check plugins with emulators and no credentials', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({ firestore: { host: '127.0.0.1', port: 8080 } })
      )
    )
    vi.stubEnv('FIRESTORE_EMULATOR_HOST', undefined)
    vi.stubEnv('FIREBASE_AUTH_EMULATOR_HOST', undefined)
    const { plugins } = await run({
      emulators: true,
      appCheck: { provider: 'ReCaptchaV3', key: 'demo' },
    })
    expect(plugins.some((p) => p.endsWith('/emulators/firestore.plugin'))).toBe(
      true
    )
    expect(plugins.some((p) => p.includes('/app-check/'))).toBe(false)
  })

  it('connects every detected emulator', async () => {
    for (const name of [
      'FIRESTORE_EMULATOR_HOST',
      'FIREBASE_AUTH_EMULATOR_HOST',
      'FIREBASE_STORAGE_EMULATOR_HOST',
    ]) {
      vi.stubEnv(name, undefined)
    }
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          auth: { host: '127.0.0.1', port: 9099 },
          firestore: { host: '127.0.0.1', port: 8080 },
          storage: { host: '127.0.0.1', port: 9199 },
        })
      )
    )
    const authOptions = { disableWarnings: true }
    const { nuxt, plugins } = await run({
      auth: true,
      emulators: { enabled: true, auth: { options: authOptions } },
    })
    expect(process.env.FIRESTORE_EMULATOR_HOST).toBe('127.0.0.1:8080')
    expect(process.env.FIREBASE_AUTH_EMULATOR_HOST).toBe('127.0.0.1:9099')
    expect(process.env.FIREBASE_STORAGE_EMULATOR_HOST).toBe('127.0.0.1:9199')
    for (const name of ['auth', 'firestore', 'storage']) {
      expect(plugins.some((p) => p.endsWith(`/emulators/${name}.plugin`))).toBe(
        true
      )
    }
    expect(nuxt.options.runtimeConfig.public.vuefire).toHaveProperty(
      'emulators.auth.options',
      authOptions
    )
  })
})

describe('plugin templates', () => {
  it.each(['', '   ', null, 42])(
    'rejects invalid firestore.databaseId %j',
    async (id) => {
      await expect(
        run({ firestore: { databaseId: id as string } })
      ).rejects.toThrow(/firestore\.databaseId/)
    }
  )

  it.each([true, false])(
    'installs the Firestore selection with ssr=%s',
    async (ssr) => {
      await run(
        { firestore: { databaseId: 'archive' }, firestorePayload: false },
        { ssr }
      )
      const contents = renderTemplate('vuefire-plugin.mjs')()
      expect(contents).toContain(
        '_VueFireFirestore("archive", nuxtApp._vuefireConnectFirestore)'
      )
      expect(contents).not.toContain('firebase/firestore')
    }
  )

  it.each([true, false])(
    'renders the VueFire plugin with ssr=%s',
    async (ssr) => {
      await run({}, { ssr })
      const contents = renderTemplate('vuefire-plugin.mjs')()
      expect(contents).not.toContain('_VueFireFirestore')
      expect(contents).toContain(
        'nuxtApp.vueApp.use(VueFire, { firebaseApp, _getAppContext: nuxtApp._vuefireGetAppContext })'
      )
      expect(contents.includes('useSSRInitialState(undefined')).toBe(ssr)
    }
  )

  it('lets app:rendered hooks filter the default cache before sending a mixed payload', async () => {
    await run({})
    const filename = 'vuefire-plugin.mjs'
    const dir = mkdtempSync(join(import.meta.dirname, 'ssr-'))
    const firebaseApp = initializeApp(
      { projectId: 'demo-vuefire' },
      'nuxt-server'
    )
    try {
      const path = join(dir, filename)
      writeFileSync(
        path,
        renderTemplate(filename)().replace('import.meta.server', 'true')
      )
      const { default: plugin } = await import(path)
      const hooks = createHooks()
      const payload = { vuefire: { f: {}, databases: {} } }
      plugin({
        $firebaseApp: firebaseApp,
        vueApp: createApp({}),
        payload,
        hooks,
        hook: hooks.hook,
      })
      const state = payload.vuefire
      const cache = { keep: 'public', remove: 'private' }
      state.databases = { '(default)': cache }
      Object.defineProperty(state, 'f', { enumerable: false, value: cache })
      hooks.hook('app:rendered', () => {
        const { f } = payload.vuefire
        for (const key of Object.keys(f)) {
          if (key === 'remove') Reflect.deleteProperty(f, key)
        }
        payload.vuefire = { ...payload.vuefire }
      })
      await hooks.callHook('app:rendered')
      expect(payload.vuefire.f).toEqual({})
      expect(payload.vuefire.databases).toEqual({
        '(default)': { keep: 'public' },
      })
      expect(state.f).toBe(cache)
    } finally {
      rmSync(dir, { recursive: true, force: true })
      await deleteApp(firebaseApp)
    }
  })

  it('renders the auth plugin with the default dependencies', async () => {
    await run({ auth: true })
    const contents = renderTemplate('vuefire-auth-plugin.client.mjs')()
    expect(contents).toContain('indexedDBLocalPersistence')
    expect(contents).toContain('browserLocalPersistence')
    expect(contents).toContain(
      'popupRedirectResolver: browserPopupRedirectResolver'
    )
    expect(contents).toMatch(/errorMap: (debug|prod)ErrorMap,/)
  })

  it.each(['', ' ', 'a/b', 'a.', '__proto__', 42, null])(
    'rejects invalid auth.tenantId %j before registering plugins',
    async (tenantId) => {
      await expect(
        run({ auth: { tenantId: tenantId as string } })
      ).rejects.toThrow(/auth\.tenantId/)
      expect(addPlugin).not.toHaveBeenCalled()
    }
  )

  it('shares only the configured tenant with the browser', async () => {
    const { nuxt } = await run({
      auth: { tenantId: 'tenant-a', sessionCookie: { checkRevoked: false } },
    })
    expect(nuxt.options.runtimeConfig.public.vuefire?.auth).toEqual({
      tenantId: 'tenant-a',
    })
    expect(nuxt.options.runtimeConfig.vuefire?.auth?.sessionCookie).toEqual({
      checkRevoked: false,
    })
  })

  it.each([undefined, 'tenant-a'])(
    'initializes the generated client plugin with the Node Auth SDK (tenant: %s)',
    async (tenantId) => {
      const { nuxt } = await run({ auth: tenantId ? { tenantId } : true })
      // VueFire's public entry also imports SDKs the Auth plugin never uses.
      const unusedSDKs = ['firestore', 'database', 'storage', 'app-check']
      onTestFinished(() => {
        for (const sdk of unusedSDKs) vi.doUnmock(`firebase/${sdk}`)
        // The cached VueFire entry still holds references to the mocks.
        vi.resetModules()
      })
      for (const sdk of unusedSDKs) {
        vi.doMock(`firebase/${sdk}`, () => ({}))
      }
      const filename = 'vuefire-auth-plugin.client.mjs'
      const dir = mkdtempSync(join(import.meta.dirname, 'auth-'))
      const firebaseApp = initializeApp(
        { apiKey: 'demo-key', projectId: 'demo-vuefire' },
        'nuxt-client'
      )
      try {
        const path = join(dir, filename)
        writeFileSync(path, renderTemplate(filename)())
        const { default: plugin } = await import(path)
        const { provide } = plugin({
          $firebaseApp: firebaseApp,
          $config: nuxt.options.runtimeConfig,
          vueApp: createApp({}),
          payload: {},
        })
        const auth = provide.firebaseAuth
        expect(auth.app).toBe(firebaseApp)
        expect(auth.tenantId).toBe(tenantId ?? null)
        await auth.authStateReady()
        expect(auth.currentUser).toBeNull()
      } finally {
        rmSync(dir, { recursive: true, force: true })
        await deleteApp(firebaseApp)
      }
    }
  )

  it('omits the disabled resolver while keeping the other Auth dependencies', async () => {
    await run({
      auth: { popupRedirectResolver: false, sessionCookie: true },
      useRole: true,
    })
    expect(renderTemplate('vuefire-mint-cookie.client.mjs')()).toContain(
      'setupMintCookie'
    )
    const contents = renderTemplate('vuefire-auth-plugin.client.mjs')()
    expect(contents).not.toContain('browserPopupRedirectResolver')
    expect(contents).not.toContain('popupRedirectResolver:')
    expect(contents).not.toContain('captureRedirect')
    expect(contents).toContain('browserLocalPersistence')
  })

  it('omits the firebase/auth import without dependencies', async () => {
    await run({ auth: true })
    const contents = renderTemplate('vuefire-auth-plugin.client.mjs')({
      errorMap: false,
      persistence: undefined,
      popupRedirectResolver: false,
    })
    expect(contents).not.toContain("from 'firebase/auth'")
  })

  it.each([
    [{ errorMap: 'verbose' }, 'Invalid auth.errorMap "verbose"'],
    [{ persistence: ['disk'] }, 'Invalid auth.persistence "disk"'],
    [
      { popupRedirectResolver: 'native' },
      'Invalid auth.popupRedirectResolver "native"',
    ],
  ])('rejects invalid auth options %j', async (invalid, message) => {
    await run({ auth: true })
    const render = renderTemplate('vuefire-auth-plugin.client.mjs')
    expect(() =>
      render({
        errorMap: false,
        persistence: undefined,
        popupRedirectResolver: false,
        ...invalid,
      })
    ).toThrow(message)
  })
})
