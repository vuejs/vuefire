import { build } from 'vite'
import { describe, expect, it } from 'vitest'
import {
  firebaseAdminCjsPlugin,
  firebaseAdminExternalsPlugin,
} from '../src/module/firebase-admin-cjs'

const wrapperId = '/project/node_modules/firebase-admin/lib/esm/app/index.js'
const wrapper = `import mod from "../../app/index.js";

export const getApps = mod.getApps;
export const initializeApp = mod.initializeApp;
`

function transform(code: string, id: string, ssr: boolean) {
  const plugin = firebaseAdminCjsPlugin()
  // @ts-expect-error: called without a plugin context, which the hook does not use
  return plugin.transform(code, id, { ssr })
}

describe('firebaseAdminCjsPlugin', () => {
  it('loads the CommonJS file with require in SSR', () => {
    const result = transform(wrapper, wrapperId, true)
    expect(result.code).toContain(
      `import { createRequire } from 'node:module'; const mod = createRequire(import.meta.url)("../../app/index.js");`
    )
    expect(result.code).not.toContain('import mod from')
    expect(result.code.split('\n')).toHaveLength(wrapper.split('\n').length)
    expect(result.code).toContain('export const getApps = mod.getApps;')
  })

  it('handles Windows paths', () => {
    const result = transform(
      wrapper,
      'C:\\project\\node_modules\\firebase-admin\\lib\\esm\\app\\index.js',
      true
    )
    expect(result.code).toContain('createRequire')
  })

  it('leaves the client build alone', () => {
    expect(transform(wrapper, wrapperId, false)).toBeUndefined()
  })

  it('leaves other modules alone', () => {
    expect(
      transform(wrapper, '/project/node_modules/other/lib/esm/index.js', true)
    ).toBeUndefined()
    expect(
      transform(
        'export const a = 1\n',
        '/project/node_modules/firebase-admin/lib/esm/app/index.js',
        true
      )
    ).toBeUndefined()
  })

  it('only applies to the dev server', () => {
    expect(firebaseAdminCjsPlugin().apply).toBe('serve')
  })
})

describe('firebaseAdminExternalsPlugin', () => {
  it('only applies to production builds', () => {
    expect(firebaseAdminExternalsPlugin().apply).toBe('build')
  })

  it.each([
    ['a function', (id: string) => id === 'user-external'],
    ['an array', ['user-external']],
  ])('keeps the externals of a project that sets %s', async (_, external) => {
    const imports = await bundle(true, external)
    expect(imports.sort()).toEqual([
      'firebase-admin',
      'firebase-admin/app',
      'jsonwebtoken',
      'user-external',
    ])
  })

  it('leaves the client build alone', async () => {
    expect(await bundle(false, ['user-external'])).toEqual(['user-external'])
  })
})

/** Builds an entry and returns the imports that stay external. */
async function bundle(
  ssr: boolean,
  external: string[] | ((id: string) => boolean)
) {
  const entry = 'virtual:entry'
  // Let Vite resolve its own runtime imports, including Node built-ins.
  const fixtures = new Set([
    entry,
    'firebase-admin',
    'firebase-admin/app',
    'jsonwebtoken',
    'firebase-admin-other',
  ])
  const result = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [
      firebaseAdminExternalsPlugin(),
      {
        name: 'fixture',
        enforce: 'pre',
        resolveId: (id) => (fixtures.has(id) ? '\0' + id : null),
        load(id) {
          if (!id.startsWith('\0') || !fixtures.has(id.slice(1))) return null
          if (id !== '\0' + entry) return 'export default 1'
          return `export * as admin from 'firebase-admin'
export * as app from 'firebase-admin/app'
export * as jwt from 'jsonwebtoken'
export * as other from 'firebase-admin-other'
export * as user from 'user-external'`
        },
      },
    ],
    build: {
      ssr,
      write: false,
      rollupOptions: {
        input: entry,
        external,
        preserveEntrySignatures: 'strict',
      },
    },
  })
  const bundle = Array.isArray(result) ? result[0] : result
  if (!bundle || !('output' in bundle)) throw new Error('Expected a Vite build')
  const entryChunk = bundle.output.find(
    (chunk) => chunk.type === 'chunk' && chunk.isEntry
  )
  if (entryChunk?.type !== 'chunk') throw new Error('Expected an entry chunk')
  // Rolldown can import createRequire for its own SSR runtime.
  return entryChunk.imports.filter((id) => id !== 'node:module')
}
