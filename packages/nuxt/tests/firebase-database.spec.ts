import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { nodeFileTrace } from '@vercel/nft'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { firebaseDatabasePlugin } from '../src/module/firebase-database'

const roots: string[] = []
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true })
})

function fixture(mixed: boolean) {
  const root = mkdtempSync(join(tmpdir(), 'vuefire-sdk-'))
  roots.push(root)
  const modules = join(root, 'node_modules')
  const firebase = join(modules, 'firebase')
  const database = join(modules, '@firebase/database')
  const app = join(firebase, 'app.js')
  mkdirSync(firebase, { recursive: true })
  writeFileSync(app, '')
  for (const path of [
    database,
    join(modules, '@firebase/app'),
    ...(mixed ? [join(firebase, 'node_modules/@firebase/app')] : []),
  ]) {
    mkdirSync(path, { recursive: true })
    writeFileSync(join(path, 'package.json'), '{}')
    writeFileSync(join(path, 'index.js'), '')
  }
  return { root, app, database }
}

describe('Firebase Database registration', () => {
  it('leaves a single SDK installation alone', async () => {
    const { root } = fixture(false)
    const nitro = {}
    expect(await firebaseDatabasePlugin(root, nitro)).toBeUndefined()
    expect(nitro).toEqual({})
  })

  it('keeps the default resolver of the Nitro tracer', async () => {
    const { root, database } = fixture(true)
    const modules = join(root, 'node_modules')
    const entry = join(database, 'index.js')
    const other = join(modules, 'other.js')
    writeFileSync(entry, "require('@firebase/app')")
    writeFileSync(other, "require('@firebase/app')")
    const nitro = { externals: { traceOptions: {} } }
    await firebaseDatabasePlugin(root, nitro)

    async function trace(file: string) {
      const { fileList, warnings } = await nodeFileTrace([file], {
        base: root,
        ...nitro.externals.traceOptions,
      })
      expect([...warnings]).toEqual([])
      return [...fileList].map((path) => path.replaceAll('\\', '/'))
    }
    const hoisted = 'node_modules/@firebase/app/index.js'
    const nested = 'node_modules/firebase/node_modules/@firebase/app/index.js'
    const fromDatabase = await trace(entry)
    expect(fromDatabase).toContain(nested)
    expect(fromDatabase).not.toContain(hoisted)
    const fromOther = await trace(other)
    expect(fromOther).toContain(hoisted)
    expect(fromOther).not.toContain(nested)
  })

  it('does not ship the tracer', () => {
    const manifest = createRequire(import.meta.url)('../package.json')
    expect(manifest.dependencies).not.toHaveProperty('@vercel/nft')
  })

  it('uses the application registry for Database in Nitro and Vite', async () => {
    const { root, app, database } = fixture(true)
    const resolve = vi.fn(async (_id: string, parent: string) => parent)
    const traceOptions = { resolve }
    const plugin = await firebaseDatabasePlugin(root, {
      externals: { traceOptions },
    })
    const importer = join(database, 'dist/index.esm.js')
    const other = join(root, 'node_modules/@firebase/database-compat/index.js')
    const trace = traceOptions.resolve
    expect(await trace('@firebase/app', importer)).toBe(app)
    expect(await trace('@firebase/app', other)).toBe(other)
    expect(await trace('@firebase/component', importer)).toBe(importer)

    const context = { resolve: vi.fn() }
    const hook = plugin?.resolveId
    if (typeof hook !== 'function') throw new Error('Expected a Vite resolver')
    // @ts-expect-error: Only resolve() is needed from the Vite context.
    hook.call(context, '@firebase/app', importer.replaceAll('\\', '/'))
    // @ts-expect-error: Only resolve() is needed from the Vite context.
    hook.call(context, '@firebase/app', other)
    expect(context.resolve).toHaveBeenCalledExactlyOnceWith(
      'firebase/app',
      app,
      {
        skipSelf: true,
      }
    )
  })
})
