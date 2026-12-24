import { addPlugin, addServerHandler, extendViteConfig } from '@nuxt/kit'
import type { Nuxt } from '@nuxt/schema'
import { afterEach, describe, expect, it, vi } from 'vitest'
import setup from '../src/module'

const log = vi.hoisted(() => vi.fn())
vi.mock('consola', () => ({
  consola: {
    withTag: () => ({ debug: log, warn: log, info: log, error: log }),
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

describe('App Hosting credentials', () => {
  it.each([
    ['production', undefined, false],
    ['production', true, false],
    ['production', 'inline-debug-value', false],
    ['development', false, false],
    ['development', true, 'private-debug-value'],
  ] as const)(
    'protects App Check credentials in %s with debug=%s',
    async (env, debug, expected) => {
      vi.stubEnv('NODE_ENV', env)
      vi.stubEnv('FIREBASE_APPCHECK_DEBUG_TOKEN', 'private-debug-value')
      vi.stubEnv('VUEFIRE_APPCHECK_DEBUG', 'true')
      const runtimeConfig = { public: {} }
      const appCheck = { provider: 'ReCaptchaV3' as const, key: 'demo', debug }
      await setup(
        { config: { projectId: 'demo-vuefire' }, appCheck, emulators: false },
        {
          options: {
            ssr: false,
            runtimeConfig,
            rootDir: '/app',
            build: { transpile: [] },
          },
        } as unknown as Nuxt
      )
      expect(appCheck.debug).toBe(debug)
      expect(runtimeConfig.public).toHaveProperty(
        'vuefire.appCheck.debug',
        expected
      )
      expect(JSON.stringify(log.mock.calls)).not.toContain('debug-value')
      if (env === 'production')
        expect(JSON.stringify(runtimeConfig.public)).not.toContain(
          'debug-value'
        )
    }
  )
  it.each([undefined, 'account.json'])(
    'requires explicit credentials for App Check on emulators (%s)',
    async (credentials) => {
      vi.stubEnv('GOOGLE_APPLICATION_CREDENTIALS', credentials)
      vi.stubEnv('FIREBASE_APPCHECK_DEBUG_TOKEN', undefined)
      vi.stubEnv('FIRESTORE_EMULATOR_HOST', undefined)
      vi.stubGlobal(
        'fetch',
        vi.fn(async () =>
          Response.json({
            firestore: { host: '127.0.0.1', port: 8080 },
          })
        )
      )
      await setup(
        {
          config: { projectId: 'demo-vuefire' },
          auth: { sessionCookie: true },
          appCheck: { provider: 'ReCaptchaV3', key: 'demo' },
          emulators: true,
          useRole: true,
        },
        {
          options: {
            ssr: true,
            runtimeConfig: { public: {} },
            rootDir: '/app',
            build: { transpile: [] },
          },
        } as unknown as Nuxt
      )
      const plugins = vi
        .mocked(addPlugin)
        .mock.calls.map(([plugin]) => String(plugin))
      expect(
        plugins.some((p) => p.endsWith('emulators/firestore.plugin'))
      ).toBe(true)
      expect(plugins.some((p) => p.endsWith('admin/plugin.server'))).toBe(true)
      expect(
        plugins.some((p) => p.endsWith('auth/plugin-user-token.server'))
      ).toBe(true)
      for (const side of ['client', 'server']) {
        expect(
          plugins.some((p) => p.endsWith('app-check/plugin.' + side))
        ).toBe(!!credentials)
      }
    }
  )

  it.each([
    { useRole: true, credentials: undefined, enabled: true },
    { useRole: false, credentials: 'account.json', enabled: true },
    { useRole: undefined, credentials: undefined, enabled: false },
    { useRole: false, credentials: '', enabled: false },
  ])(
    'registers the server plugins with %j',
    async ({ useRole, credentials, enabled }) => {
      vi.stubEnv('GOOGLE_APPLICATION_CREDENTIALS', credentials)
      vi.stubEnv('FIREBASE_APPCHECK_DEBUG_TOKEN', undefined)
      const runtimeConfig = { public: {} }
      const original = vi.fn((_id: string) => 'namespace')
      const nitro = { commonJS: { requireReturnsDefault: original } }
      await setup(
        {
          config: { projectId: 'demo-vuefire' },
          auth: { sessionCookie: true },
          appCheck: { provider: 'ReCaptchaV3', key: 'demo' },
          emulators: false,
          useRole,
        },
        {
          options: {
            ssr: true,
            nitro,
            runtimeConfig,
            rootDir: '/app',
            build: { transpile: [] },
          },
        } as unknown as Nuxt
      )

      const configure = vi.mocked(extendViteConfig).mock.calls[0]?.[0]
      if (!configure) throw new Error('Expected a Vite config hook')
      const config = {}
      await configure(config)
      expect(config).toMatchObject({
        resolve: { dedupe: expect.arrayContaining(['firebase/app']) },
        optimizeDeps: {
          exclude: expect.arrayContaining(['firebase-admin/app']),
        },
        plugins: [
          expect.objectContaining({ name: 'nuxt-vuefire:firebase-admin-cjs' }),
          expect.objectContaining({
            name: 'nuxt-vuefire:firebase-admin-externals',
          }),
          expect.objectContaining({ name: 'vuefire:firestore-ssr' }),
        ],
      })
      expect(nitro).toMatchObject({
        externals: {
          external: expect.arrayContaining(['firebase-admin', 'jsonwebtoken']),
        },
      })

      const plugins = vi
        .mocked(addPlugin)
        .mock.calls.map(([plugin]) => String(plugin))
      for (const path of [
        'admin/plugin.server',
        'auth/plugin-user-token.server',
        'app-check/plugin.server',
      ]) {
        expect(plugins.some((plugin) => plugin.endsWith(path))).toBe(enabled)
      }
      if (enabled) {
        expect(addServerHandler).toHaveBeenCalledWith(
          expect.objectContaining({ route: '/api/__session', method: 'post' })
        )
        expect(addServerHandler).toHaveBeenCalledWith({
          middleware: true,
          handler: expect.stringContaining('auth/scoped-logout'),
        })
      } else {
        expect(addServerHandler).not.toHaveBeenCalled()
      }
      const resolve = nitro.commonJS.requireReturnsDefault
      expect(resolve('jsonwebtoken')).toBe(enabled ? 'preferred' : 'namespace')
      expect(resolve('other-module')).toBe('namespace')
      expect(original).toHaveBeenCalledWith('other-module')
      expect(runtimeConfig.public).not.toHaveProperty('vuefire.useRole')
      if (!credentials)
        expect(process.env.GOOGLE_APPLICATION_CREDENTIALS).toBe(credentials)
    }
  )
})

it.each([
  ['no admin options', undefined],
  ['admin options without a project', { options: {} }],
])(
  'passes the emulator projectId to the admin app with %s',
  async (_label, admin) => {
    vi.stubEnv('GOOGLE_APPLICATION_CREDENTIALS', undefined)
    vi.stubEnv('FIRESTORE_EMULATOR_HOST', undefined)
    vi.stubEnv('FIREBASE_AUTH_EMULATOR_HOST', undefined)
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({ auth: { host: '127.0.0.1', port: 9099 } })
      )
    )
    const runtimeConfig: Record<string, any> = { public: {} }
    await setup(
      {
        config: { projectId: 'demo-vuefire' },
        auth: { sessionCookie: true },
        emulators: true,
        admin,
      },
      {
        options: {
          ssr: true,
          runtimeConfig,
          rootDir: '/app',
          build: { transpile: [] },
        },
      } as unknown as Nuxt
    )
    expect(runtimeConfig.vuefire.admin.options.projectId).toBe('demo-vuefire')
  }
)

it.each([
  [false, false],
  [{ sessionCookie: true }, true],
])('connects the Auth emulator only with auth=%j', async (auth, expected) => {
  vi.stubEnv('FIREBASE_AUTH_EMULATOR_HOST', undefined)
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      Response.json({ auth: { host: '127.0.0.1', port: 9099 } })
    )
  )
  await setup(
    { config: { projectId: 'demo-vuefire' }, auth, emulators: true },
    {
      options: {
        ssr: true,
        runtimeConfig: { public: {} },
        rootDir: '/app',
        build: { transpile: [] },
      },
    } as unknown as Nuxt
  )
  const plugins = vi.mocked(addPlugin).mock.calls.map(([p]) => String(p))
  expect(plugins.some((p) => p.endsWith('emulators/auth.plugin'))).toBe(
    expected
  )
})

// Linked packages are always bundled, so the fixtures cannot load a second copy of Vue.
it('bundles VueFire to share the Vue instance of the app', async () => {
  const transpile: string[] = []
  await setup({ config: { projectId: 'demo-vuefire' }, emulators: false }, {
    options: {
      ssr: true,
      runtimeConfig: { public: {} },
      rootDir: '/app',
      build: { transpile },
    },
  } as unknown as Nuxt)
  expect(transpile).toEqual(expect.arrayContaining(['vuefire', 'vue-demi']))
})
