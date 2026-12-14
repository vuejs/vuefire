import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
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
