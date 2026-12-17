import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'
import { optionalExports } from './firestore/ssr-exports'

const lookup = fileURLToPath(
  new URL('./firestore/ssr-sdk.mjs', import.meta.url)
).replaceAll('\\', '/')

/**
 * Let Vite tree-shake the optional Firestore SSR value codecs in client builds.
 * @returns A Vite plugin for the current installation of VueFire.
 */
export function VueFireVite(): Plugin {
  return {
    name: 'vuefire:firestore-ssr',
    apply: 'build',
    enforce: 'pre',
    async transform(_, id, options) {
      if (options?.ssr || id.replaceAll('\\', '/') !== lookup || !this.load)
        return

      // Ask the bundler from the lookup's location. Resolving in the app or
      // checking a version number can select a different copy of Firebase.
      const entry = await this.resolve('firebase/firestore', id)
      if (
        !entry ||
        entry.external ||
        entry.id.includes('\0') ||
        !/\/node_modules\/firebase\/firestore\/dist\/(esm\/)?index\.esm\.js$/.test(
          entry.id
        )
      )
        return

      // The browser entry re-exports @firebase/firestore. Only follow this
      // known facade. Keep dynamic lookup for aliases or incomplete metadata.
      const facade = await this.load({
        ...entry,
        resolveDependencies: true,
      })
      if (
        facade.exports?.length !== 1 ||
        facade.exports[0] !== '*' ||
        facade.importedIds.length !== 1
      )
        return
      // An external dependency may have a normal absolute path and no module
      // info yet. Loading it here would register it as an internal module.
      const sdk = await this.resolve('@firebase/firestore', entry.id)
      if (
        !sdk ||
        sdk.external ||
        sdk.id !== facade.importedIds[0] ||
        sdk.id.includes('\0') ||
        !/\/node_modules\/@firebase\/firestore\/dist\/index\.esm(2017)?\.js$/.test(
          sdk.id
        )
      )
        return
      const { exports } = await this.load(sdk)
      if (
        !exports?.includes('Bytes') ||
        exports.includes('*') ||
        exports.includes('vector') !== exports.includes('VectorValue')
      )
        return

      const names = optionalExports.filter((name) => exports.includes(name))
      const list = names.join(', ')
      return {
        code: list
          ? `import { ${list} } from 'firebase/firestore'
const sdk = { ${list} }
export function optionalExport(name) { return sdk[name] }`
          : 'export function optionalExport() {}',
        map: null,
      }
    },
  }
}
