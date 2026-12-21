import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { expect, it } from 'vitest'

// Use Node's package exports, without Vite's ESM interop.
const require = createRequire(import.meta.url)
const manifest = require('../package.json')

it('declares the runtime imports needed in an isolated Nuxt app', () => {
  expect(manifest.peerDependencies).toHaveProperty('vue')
  expect(manifest.dependencies).toHaveProperty('h3')
})

it('avoids a duplicate Vue auto-import in linked VueFire builds', async () => {
  // Use the auto-import engine installed with Nuxt.
  const { createUnimport } = createRequire(import.meta.resolve('nuxt'))(
    'unimport'
  )
  const autoImports = createUnimport({
    imports: [{ from: 'vue', name: 'hasInjectionContext' }],
  })
  const source = readFileSync(
    new URL('../../../dist/app/index.mjs', import.meta.url),
    'utf8'
  )
  const { imports } = await autoImports.injectImports(source)
  expect(imports).toEqual([])
})

it('loads the built Nuxt module as a callable CommonJS export', async () => {
  const vuefire = require('nuxt-vuefire')
  expect(typeof vuefire).toBe('function')
  expect(vuefire.meta).toMatchObject({
    name: 'vuefire',
    configKey: 'vuefire',
    compatibility: { nuxt: '>=3.6.2' },
    version: manifest.version,
  })
  expect(await vuefire.getMeta()).toEqual(vuefire.meta)
  expect(require.resolve('nuxt-vuefire')).toBe(require.resolve('..'))

  // Nuxt skips a module that was already installed. Exercise the ESM handoff.
  const nuxt = { options: { _requiredModules: { vuefire: true } } }
  await expect(vuefire({}, nuxt)).resolves.toBe(false)
})

it('ships the legacy plugin template with app-scoped SSR state', () => {
  const path = require.resolve('nuxt-vuefire/templates/plugin.ejs')
  expect(manifest.files).toContain('templates')
  const template = readFileSync(path, 'utf8')
  expect(template).toContain(
    'nuxtApp.vueApp.use(VueFire, { firebaseApp, _getAppContext: nuxtApp._vuefireGetAppContext })'
  )
  expect(template).toContain('<% if (options.ssr) { %>')
  expect(template).toContain(
    'useSSRInitialState(undefined, firebaseApp, nuxtApp.vueApp)'
  )
  expect(template).toContain(
    'useSSRInitialState(nuxtApp.payload.vuefire, firebaseApp, nuxtApp.vueApp)'
  )
})
