import { addPlugin, addServerHandler } from '@nuxt/kit'
import type { Nuxt } from '@nuxt/schema'
import { afterEach, describe, expect, it, vi } from 'vitest'
import setup from '../src/module'

vi.mock('@nuxt/kit', () => ({
  defineNuxtModule: (definition: { setup: unknown }) => definition.setup,
  createResolver: () => ({ resolve: (...parts: string[]) => parts.join('/') }),
  addImports: vi.fn(),
  addPlugin: vi.fn(),
  addPluginTemplate: vi.fn(),
  addServerHandler: vi.fn(),
}))

afterEach(() => {
  vi.unstubAllEnvs()
  vi.clearAllMocks()
})

describe('App Hosting credentials', () => {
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
            runtimeConfig,
            rootDir: '/app',
            build: { transpile: [] },
          },
        } as unknown as Nuxt
      )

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
      expect(addServerHandler).toHaveBeenCalledTimes(enabled ? 1 : 0)
      expect(runtimeConfig.public).not.toHaveProperty('vuefire.useRole')
      if (!credentials)
        expect(process.env.GOOGLE_APPLICATION_CREDENTIALS).toBe(credentials)
    }
  )
})
