// @vitest-environment node
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { build, type Plugin } from 'vite'
import { describe, expect, it, vi } from 'vitest'
import { VueFireVite } from '../src/vite'

// Exercise the published module layout and the bundler's real export metadata.
// The SDK fixture keeps the CI matrix independent of installed Firebase versions.
const require = createRequire(import.meta.url)
const lookup = resolve('dist/firestore/ssr-sdk.mjs').replaceAll('\\', '/')
const sourceLookup = lookup.replace('/dist/', '/src/')
const facade = '/nested/node_modules/firebase/firestore/dist/esm/index.esm.js'
const sdk = '/nested/node_modules/@firebase/firestore/dist/index.esm2017.js'
const vectors = ['VectorValue', 'vector']
const bson = [
  'BsonObjectId',
  'BsonTimestamp',
  'Decimal128Value',
  'Int32Value',
  'RegexValue',
  'MinKey',
  'MaxKey',
]

async function bundle(names: string[], entry = facade) {
  const warnings: string[] = []
  let output = ''
  const plugin: Plugin = require('vuefire/vite').VueFireVite()
  await build({
    configFile: false,
    logLevel: 'silent',
    build: {
      write: false,
      lib: { entry: lookup, formats: ['es'] },
      rollupOptions: {
        onwarn(warning) {
          warnings.push(warning.message)
        },
      },
    },
    plugins: [
      plugin,
      {
        name: 'fixture-firestore',
        enforce: 'pre',
        resolveId(id, importer) {
          if (id === 'firebase/firestore' && importer === lookup) return entry
          if (id === '@firebase/firestore' && importer === entry) return sdk
        },
        load(id) {
          if (id === entry) return 'export * from "@firebase/firestore"'
          if (id === sdk)
            return ['Bytes', 'unusedAPI', ...names]
              .map((name) => `export const ${name} = "marker-${name}"`)
              .join('\n')
        },
        generateBundle(_, bundle) {
          for (const chunk of Object.values(bundle))
            if (chunk.type === 'chunk') output += chunk.code
        },
      },
    ],
  })
  expect(warnings).toEqual([])
  expect(output).toContain('optionalExport')
  return output
}

describe('Firestore SSR tree shaking', () => {
  it.each([
    ['9', []],
    ['10-12', vectors],
    ['13', [...vectors, ...bson]],
  ] as const)(
    'retains only available codecs for Firebase %s',
    async (_, names) => {
      const output = await bundle([...names])
      expect(output).not.toContain('marker-unusedAPI')
      for (const name of names) expect(output).toContain('marker-' + name)
    }
  )

  it('keeps the namespace for a custom alias or incomplete vector metadata', async () => {
    expect(await bundle(vectors, '\0custom-sdk')).toContain('marker-unusedAPI')
    expect(await bundle(['vector'])).toContain('marker-unusedAPI')
  })

  it.each([
    ['missing entry', null, [sdk], ['Bytes'], 0],
    ['external entry', { id: facade, external: true }, [sdk], ['Bytes'], 0],
    ['ambiguous facade', { id: facade }, [sdk, '/other'], ['Bytes'], 1],
    ['missing Bytes', { id: facade }, [sdk], vectors, 2],
    ['unknown re-exports', { id: facade }, [sdk], ['Bytes', '*'], 2],
    ['incomplete vector pair', { id: facade }, [sdk], ['Bytes', 'vector'], 2],
  ] as const)(
    'keeps dynamic lookup for %s',
    async (_, entry, importedIds, exports, loads) => {
      const transform = VueFireVite().transform
      if (typeof transform !== 'function') throw new Error('Missing transform')
      const context = {
        resolve: vi
          .fn()
          .mockResolvedValueOnce(entry)
          .mockResolvedValueOnce({ id: sdk }),
        load: vi
          .fn()
          .mockResolvedValueOnce({ exports: ['*'], importedIds })
          .mockResolvedValueOnce({ exports }),
      }
      expect(
        await Reflect.apply(transform, context, ['', sourceLookup, {}])
      ).toBeUndefined()
      expect(context.load).toHaveBeenCalledTimes(loads)
    }
  )

  it.each(['external', 'different', 'internal', 'legacy'] as const)(
    'respects %s SDK resolutions and preserves plugin metadata',
    async (mode) => {
      const transform = VueFireVite().transform
      if (typeof transform !== 'function') throw new Error('Missing transform')
      const entry = { id: facade, meta: { custom: true } }
      const dependency = {
        id: mode === 'different' ? '/other' + sdk : sdk,
        external: mode === 'external' ? 'absolute' : false,
        moduleSideEffects: false,
      }
      const context = {
        resolve: vi
          .fn()
          .mockResolvedValueOnce(entry)
          .mockResolvedValueOnce(dependency),
        load: vi
          .fn()
          .mockResolvedValueOnce({ exports: ['*'], importedIds: [sdk] })
          .mockResolvedValueOnce({
            exports: mode === 'legacy' ? ['Bytes'] : ['Bytes', ...vectors],
          }),
      }
      const result = await Reflect.apply(transform, context, [
        '',
        sourceLookup,
        {},
      ])
      expect(context.resolve).toHaveBeenCalledWith(
        'firebase/firestore',
        sourceLookup
      )
      expect(context.resolve).toHaveBeenCalledWith(
        '@firebase/firestore',
        facade
      )
      expect(context.load).toHaveBeenCalledWith({
        ...entry,
        resolveDependencies: true,
      })
      if (mode === 'legacy') {
        expect(result?.code).toContain('export function optionalExport')
        expect(result?.code).not.toContain('import')
      } else if (mode === 'internal') {
        expect(context.load).toHaveBeenCalledWith(dependency)
        expect(result?.code).toContain('VectorValue')
      } else {
        expect(context.load).toHaveBeenCalledTimes(1)
        expect(result).toBeUndefined()
      }
    }
  )

  it('never probes the SDK for server builds or another VueFire installation', async () => {
    const plugin = VueFireVite()
    expect(plugin.apply).toBe('build')
    const transform = plugin.transform
    if (typeof transform !== 'function') throw new Error('Missing transform')
    const context = {
      load() {
        throw new Error('Unexpected SDK load')
      },
    }
    for (const [id, ssr] of [
      [sourceLookup, true],
      ['/other' + sourceLookup, false],
    ] as const) {
      expect(
        await Reflect.apply(transform, context, ['', id, { ssr }])
      ).toBeUndefined()
    }
  })
})
