import { createRequire } from 'node:module'
import { expect, it } from 'vitest'

// Use Node's package exports, without Vite's ESM interop.
const require = createRequire(import.meta.url)
const manifest = require('../package.json')

it('loads the built Nuxt module as a callable CommonJS export', async () => {
  const vuefire = require('nuxt-vuefire')
  expect(typeof vuefire).toBe('function')
  expect(vuefire.meta).toMatchObject({
    name: 'vuefire',
    configKey: 'vuefire',
    version: manifest.version,
  })
  expect(await vuefire.getMeta()).toEqual(vuefire.meta)
  expect(require.resolve('nuxt-vuefire')).toBe(require.resolve('..'))

  // Nuxt skips a module that was already installed. Exercise the ESM handoff.
  const nuxt = { options: { _requiredModules: { vuefire: true } } }
  await expect(vuefire({}, nuxt)).resolves.toBe(false)
})
