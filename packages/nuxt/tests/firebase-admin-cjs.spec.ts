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

  it('externalizes firebase-admin and jsonwebtoken in classic SSR builds only', () => {
    const plugin = firebaseAdminExternalsPlugin()
    const configHook = plugin.config as (
      config: Record<string, unknown>,
      env: { command: string; mode: string; isSsrBuild?: boolean }
    ) => { build?: { rollupOptions?: { external?: RegExp[] } } } | undefined

    expect(
      configHook(
        {},
        { command: 'build', mode: 'production', isSsrBuild: false }
      )
    ).toBeUndefined()

    const ssrConfig = configHook(
      {},
      { command: 'build', mode: 'production', isSsrBuild: true }
    )
    const external = ssrConfig?.build?.rollupOptions?.external?.[0]
    expect(external).toBeInstanceOf(RegExp)
    expect(external!.test('firebase-admin')).toBe(true)
    expect(external!.test('firebase-admin/app')).toBe(true)
    expect(external!.test('firebase-admin/auth')).toBe(true)
    expect(external!.test('firebase-admin/app-check')).toBe(true)
    expect(external!.test('jsonwebtoken')).toBe(true)
    expect(external!.test('firebase/app')).toBe(false)
    expect(external!.test('vue')).toBe(false)
  })

  it('externalizes firebase-admin and jsonwebtoken in the ssr Vite environment only', () => {
    const plugin = firebaseAdminExternalsPlugin()
    const envHook = plugin.configEnvironment as (
      name: string
    ) => { build?: { rollupOptions?: { external?: RegExp[] } } } | undefined

    expect(envHook('client')).toBeUndefined()
    const ssrEnv = envHook('ssr')
    const external = ssrEnv?.build?.rollupOptions?.external?.[0]
    expect(external).toBeInstanceOf(RegExp)
    expect(external!.test('firebase-admin/auth')).toBe(true)
    expect(external!.test('jsonwebtoken')).toBe(true)
    expect(external!.test('firebase/auth')).toBe(false)
  })
})
