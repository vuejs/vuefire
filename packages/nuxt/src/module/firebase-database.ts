import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import type { NitroConfig, NitroOptions } from 'nitropack'
import type { Plugin } from 'vite'

type TraceOptions = NonNullable<
  NonNullable<NitroOptions['externals']>['traceOptions']
>

// Some versions of @firebase/database import @firebase/app without declaring
// it as a peer. In a workspace that can register Database on a sibling SDK.
export async function firebaseDatabasePlugin(
  rootDir: string,
  nitro: NitroConfig
): Promise<Plugin | undefined> {
  let app: string
  let database: string
  let registry: string
  try {
    app = createRequire(resolve(rootDir, 'package.json')).resolve(
      'firebase/app'
    )
    const sdk = createRequire(app)
    database = sdk.resolve('@firebase/database/package.json')
    registry = sdk.resolve('@firebase/app')
  } catch (error) {
    // Nuxt can prepare a project before its optional SDKs are installed.
    if ((error as NodeJS.ErrnoException).code === 'MODULE_NOT_FOUND') return
    throw error
  }
  try {
    if (createRequire(database).resolve('@firebase/app') === registry) return
  } catch (error) {
    // A strict install may not hoist any copy beside Database.
    if ((error as NodeJS.ErrnoException).code !== 'MODULE_NOT_FOUND')
      throw error
  }

  // Limit the correction to this SDK's Database package. Keep Firebase Admin
  // and other copies of the client SDK on their own dependency trees.
  const prefix = dirname(database).replaceAll('\\', '/') + '/'
  function usesApp(id: string, importer?: string) {
    return (
      id === '@firebase/app' &&
      importer?.replaceAll('\\', '/').startsWith(prefix)
    )
  }

  // Nitro traces external packages separately from Vite's client bundle.
  // Give the tracer the same parent for both ESM and CommonJS resolution.
  nitro.externals ??= {}
  // NitroConfig's deep partial type erases the resolver's call signature.
  const trace = (nitro.externals.traceOptions ??= {}) as TraceOptions
  const previous = trace.resolve
  trace.resolve = function (id, parent, job, cjs) {
    // This option shadows the tracer's own resolver, which stays on its class.
    // Reading it there avoids a dependency on the tracer Nitro already ships.
    const resolveId = previous ?? Object.getPrototypeOf(job).resolve
    return resolveId.call(job, id, usesApp(id, parent) ? app : parent, job, cjs)
  }

  return {
    name: 'nuxt-vuefire:firebase-database',
    enforce: 'pre',
    resolveId(id, importer) {
      if (usesApp(id, importer)) {
        return this.resolve('firebase/app', app, { skipSelf: true })
      }
    },
  }
}
