/**
 * @module nuxt-vuefire
 */
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import {
  addImports,
  addPlugin,
  addPluginTemplate,
  addServerHandler,
  createResolver,
  defineNuxtModule,
  extendViteConfig,
} from '@nuxt/kit'
// cannot import from firebase/app because the build fails, maybe a nuxt bug?
import type { FirebaseApp, FirebaseOptions } from 'firebase/app'
import type { App as FirebaseAdminApp } from 'firebase-admin/app'
import type { NitroConfig } from 'nitropack'
import { markRaw } from 'vue'
import { consola } from 'consola'
import type {
  VueFireNuxtModuleOptions,
  VueFireNuxtModuleOptionsResolved,
} from './module/options'
import {
  type FirebaseEmulatorsToEnable,
  autodetectEmulators,
} from './module/emulators'
import {
  firebaseAdminCjsPlugin,
  firebaseAdminExternalsPlugin,
} from './module/firebase-admin-cjs'
import { firebaseDatabasePlugin } from './module/firebase-database'

const logger = consola.withTag('nuxt-vuefire module')

export default defineNuxtModule<VueFireNuxtModuleOptions>({
  meta: {
    name: 'vuefire',
    configKey: 'vuefire',
    compatibility: {
      nuxt: '>=3.6.2',
    },
  },

  defaults: {
    optionsApiPlugin: false,
    emulators: { enabled: true },
    useRole: false,
  },

  async setup(_options, nuxt) {
    // ensure provided options are valid
    if (!_options.config) {
      throw new Error(
        '[nuxt-vuefire]: Missing firebase config. Provide a "config" option to the VueFire module options.'
      )
    }

    const databaseId = _options.firestore?.databaseId
    if (
      databaseId !== undefined &&
      (typeof databaseId !== 'string' || !databaseId.trim())
    ) {
      throw new TypeError(
        '[nuxt-vuefire]: firestore.databaseId must be a non-empty string.'
      )
    }

    // resolve options
    const isAuthEnabled =
      typeof _options.auth === 'object'
        ? (_options.auth.enabled ?? true) // allows user to comment out enabled: false
        : !!_options.auth

    const options = {
      ..._options,
      // Keep the public runtime configuration independent of the caller's options.
      appCheck: _options.appCheck && { ..._options.appCheck },
      // NOTE: TS complains otherwise
      config: _options.config,
      // ensure the resolved version easier to consume
      emulators: {
        enabled:
          typeof _options.emulators === 'object'
            ? (_options.emulators.enabled ?? true) // allows user to comment out enabled: false
            : !!_options.emulators,
        ...(typeof _options.emulators === 'object' ? _options.emulators : {}),
      },
      auth: {
        enabled: isAuthEnabled,
        errorMap: process.env.NODE_ENV !== 'production' ? 'debug' : 'prod',
        persistence: ['indexedDBLocal', 'browserLocal'],
        popupRedirectResolver: 'browser',
        ...(typeof _options.auth === 'object' ? _options.auth : {}),
      },
    } satisfies VueFireNuxtModuleOptionsResolved

    nuxt.options.runtimeConfig.public.vuefire ??= {}
    // avoid any nested reactivity as it's not needed
    markRaw(nuxt.options.runtimeConfig.public.vuefire)
    // Let plugins and the user access the firebase config within the app
    nuxt.options.runtimeConfig.public.vuefire.config = _options.config
    const production = process.env.NODE_ENV === 'production'
    if (production && options.appCheck) {
      options.appCheck.debug = false
    }
    nuxt.options.runtimeConfig.public.vuefire.appCheck = options.appCheck

    // server only options
    nuxt.options.runtimeConfig.vuefire ??= {}
    markRaw(nuxt.options.runtimeConfig.vuefire)
    nuxt.options.runtimeConfig.vuefire.admin ??= options.admin
    // allows getting the session cookie options
    nuxt.options.runtimeConfig.vuefire.auth ??= options.auth

    // configure transpilation
    const { resolve } = createResolver(import.meta.url)
    const runtimeDir = fileURLToPath(new URL('./runtime', import.meta.url))

    // we need this to avoid some warnings about missing credentials and ssr
    const emulatorsConfig = await autodetectEmulators(options, logger)

    addPlugin(resolve(runtimeDir, 'payload-plugin'))
    // Register separately so the document ID handler never imports Firestore.
    if (options.firestorePayload !== false) {
      addPlugin(resolve(runtimeDir, 'firestore-payload-plugin'))
    }

    // Bundle VueFire with the app. If Nitro bundles Vue but keeps VueFire external, VueFire loads another copy of Vue and
    // cannot find the current app in plugins and middleware. This happens with pnpm if `vue` is not a direct dependency.
    nuxt.options.build.transpile.push(runtimeDir, 'vuefire', 'vue-demi')

    const credentials = process.env.GOOGLE_APPLICATION_CREDENTIALS
    const hasServiceAccount = options.useRole || !!credentials

    if (credentials && !credentials.startsWith('{')) {
      process.env.GOOGLE_APPLICATION_CREDENTIALS = resolve(
        nuxt.options.rootDir,
        credentials
      )
    }

    // NOTE: the order of the plugins is reversed, so we end by adding the app plugin which is used by all other
    // plugins

    if (options.appCheck) {
      // App Hosting's runtime role cannot sign App Check tokens locally.
      if (!credentials && emulatorsConfig) {
        logger.info(
          'Disabling App Check in the emulators because no Admin SDK credentials are configured.'
        )
      } else {
        if (
          !production &&
          process.env.FIREBASE_APPCHECK_DEBUG_TOKEN &&
          (options.appCheck.debug === true || options.appCheck.debug == null)
        ) {
          logger.debug('Using App Check debug credentials from the environment')
          options.appCheck.debug = process.env.FIREBASE_APPCHECK_DEBUG_TOKEN
        } else if (!production && emulatorsConfig) {
          logger.debug('Detected Emulators environment, using debug App Check')
          options.appCheck.debug ??= true
        }

        addPlugin(resolve(runtimeDir, 'app-check/plugin.client'))
        // Emulator-only setups without credentials were excluded above.
        if (hasServiceAccount) {
          addPlugin(resolve(runtimeDir, 'app-check/plugin.server'))
        } else if (nuxt.options.ssr) {
          logger.warn(
            'You activated both SSR and app-check but you are not providing a service account for the admin SDK. See https://vuefire.vuejs.org/nuxt/getting-started.html#Configuring-the-Admin-SDK.'
          )
        }
      }
    }

    // this adds the VueFire plugin and handle SSR state serialization and hydration
    addPluginTemplate({
      getContents({ options }) {
        return renderVueFirePluginTemplate(options.ssr, options.databaseId)
      },
      filename: 'vuefire-plugin.mjs',
      options: {
        ssr: nuxt.options.ssr,
        databaseId,
      },
    })

    if (options.auth.enabled) {
      const { tenantId } = options.auth
      if (tenantId !== undefined) {
        // Match Core's tenant validation before a request reaches the Admin SDK.
        if (
          typeof tenantId !== 'string' ||
          !/^[\w.~-]+$/.test(tenantId) ||
          tenantId.endsWith('.') ||
          tenantId in Object.prototype
        ) {
          throw new TypeError('[nuxt-vuefire]: Invalid auth.tenantId.')
        }
        nuxt.options.runtimeConfig.public.vuefire.authTenantId = tenantId
      }

      if (nuxt.options.ssr && !hasServiceAccount && !emulatorsConfig) {
        logger.warn(
          'You activated both SSR and auth but you are not providing a service account for the admin SDK. See https://vuefire.vuejs.org/nuxt/getting-started.html#Configuring-the-Admin-SDK.'
        )
      }

      if (
        nuxt.options.ssr &&
        (hasServiceAccount || emulatorsConfig) &&
        options.auth.sessionCookie
      ) {
        logger.debug('Enabling session cookie verification endpoint')
        const endpoint =
          typeof options.auth.sessionCookie === 'object'
            ? (options.auth.sessionCookie.endpoint ?? '/api/__session')
            : '/api/__session'
        if (
          typeof endpoint !== 'string' ||
          !/^\/[\w-]+(?:\/[\w-]+)*\/?$/.test(endpoint)
        ) {
          throw new Error(
            '[nuxt-vuefire]: session cookie endpoint must be a same-origin path'
          )
        }
        // Nitro may bundle the Admin SDK's CommonJS require('jsonwebtoken').
        // Node's namespace wrapper does not expose verify as a named export.
        const nitro = (nuxt.options.nitro ??= {}) as NitroConfig
        nitro.commonJS ??= {}
        const original = nitro.commonJS.requireReturnsDefault
        nitro.commonJS.requireReturnsDefault = (id) =>
          id === 'jsonwebtoken'
            ? 'preferred'
            : typeof original === 'function'
              ? original(id)
              : (original ?? 'auto')
        // Match Nitro's file routes so H3 keeps GET and POST on one route.
        addServerHandler({
          route: endpoint.replace(/\/$/, ''),
          method: 'post',
          handler: resolve(runtimeDir, './auth/api.session-verification'),
        })

        // must be added after (which means before in code) the plugin module
        addPluginTemplate({
          filename: 'vuefire-mint-cookie.client.mjs',
          getContents: () =>
            `import { defineNuxtPlugin } from '#imports'\nimport { setupMintCookie } from ${JSON.stringify(resolve(runtimeDir, 'auth/plugin-mint-cookie.client'))}\nexport default defineNuxtPlugin(nuxtApp => setupMintCookie(nuxtApp, ${JSON.stringify(endpoint)}))`,
        })
      }

      // loads the user on the current app
      if (!options.auth.clientOnly) {
        addPlugin(resolve(runtimeDir, 'auth/plugin-authenticate-user.server'))
      }
    }

    // Emulators must be enabled after the app is initialized but before some APIs like auth.signinWithCustomToken() are called

    if (emulatorsConfig) {
      const emulators = emulatorsConfig
      // add the option to disable the warning. It only exists in Auth
      if (emulators?.auth) {
        emulators.auth.options = options.emulators.auth?.options
      }

      // expose the detected emulators to the plugins
      nuxt.options.runtimeConfig.public.vuefire.emulators = emulators

      for (const serviceName in emulators) {
        const { host, port } = emulators[serviceName as keyof typeof emulators]
        // set the env variables so they are picked up automatically by the admin SDK
        process.env[
          serviceName === 'firestore'
            ? 'FIRESTORE_EMULATOR_HOST'
            : `FIREBASE_${serviceName.toUpperCase()}_EMULATOR_HOST`
        ] = `${host}:${port}`
        logger.info(`Enabling ${serviceName} emulator at ${host}:${port}`)
        addPlugin(resolve(runtimeDir, `emulators/${serviceName}.plugin`))
      }
    }

    // we must initialize auth before emulators
    if (options.auth.enabled) {
      // hydrates the user if any
      addPluginTemplate({
        getContents({ options }) {
          return renderVueFireAuthClientPluginTemplate(options)
        },
        filename: 'vuefire-auth-plugin.client.mjs',
        options: {
          ...options.auth,
        },
      })
      addPlugin(resolve(runtimeDir, 'auth/plugin.server'))

      addVueFireImports([
        // auth
        { from: 'vuefire', name: 'useFirebaseAuth' },
      ])
      // these are improved for nuxt to avoid the need to pass the app name and to isolate per-request SSR state
      addImports([
        {
          from: resolve(runtimeDir, 'auth/composables'),
          name: 'getCurrentUser',
        },
        {
          from: resolve(runtimeDir, 'auth/composables'),
          name: 'useCurrentUser',
        },
      ])
    }

    // adds the firebase app to each application
    addPlugin(resolve(runtimeDir, 'app/plugin.client'))
    addPlugin(resolve(runtimeDir, 'app/plugin.server'))

    // we start the admin app before the regular app so we can have access to the user uid everywhere
    if (options.admin || nuxt.options.ssr) {
      if (!nuxt.options.ssr) {
        logger.warn(
          'The "admin" option is only used during SSR. You should reenable SSR to use it or remove it if you are not doing SSR or SSG.'
        )
      }

      if (hasServiceAccount || emulatorsConfig) {
        if (options.auth.enabled && options.auth.sessionCookie) {
          // decodes user token from cookie if any
          addPlugin(resolve(runtimeDir, 'auth/plugin-user-token.server'))
        }

        // injects firebaseAdminApp
        addPlugin(resolve(runtimeDir, 'admin/plugin.server'))

        // We need the projectId to be explicitly set for the admin SDK to work
        // The admin plugin reads its options from the runtime config, which was filled in before emulators were detected
        if (emulatorsConfig) {
          const admin = (nuxt.options.runtimeConfig.vuefire.admin ??= {})
          admin.options ??= {}
          admin.options.projectId ??= options.config.projectId
        }
      }
    }

    // Add auto imports that are useful to be auto imported

    // these imports are overridden by nuxt-vuefire to allow being used in more places like plugins and middlewares
    addImports([
      // app
      {
        from: resolve(runtimeDir, 'app/composables'),
        name: 'useFirebaseApp',
      },
    ])

    addVueFireImports([
      // firestore
      { from: 'vuefire', name: 'useFirestore' },
      { from: 'vuefire', name: 'useDocument' },
      { from: 'vuefire', name: 'useCollection' },
      { from: 'vuefire', name: 'useCollectionMap' },

      // database
      { from: 'vuefire', name: 'useDatabase' },
      { from: 'vuefire', name: 'useDatabaseList' },
      { from: 'vuefire', name: 'useDatabaseObject' },

      // storage
      { from: 'vuefire', name: 'useFirebaseStorage' },
      { from: 'vuefire', name: 'useStorageFile' },
      { from: 'vuefire', name: 'useStorageFileUrl' },
      { from: 'vuefire', name: 'useStorageFileMetadata' },
      { from: 'vuefire', name: 'useStorageList' },
    ])

    const nitro = (nuxt.options.nitro ??= {}) as NitroConfig
    nitro.externals ??= {}
    nitro.externals.external ??= []
    for (const pkg of ['firebase-admin', 'jsonwebtoken']) {
      if (!nitro.externals.external.includes(pkg)) {
        nitro.externals.external.push(pkg)
      }
    }

    const databasePlugin = await firebaseDatabasePlugin(
      nuxt.options.rootDir,
      nitro
    )
    if (databasePlugin && nuxt.options.dev) {
      // In dev, Node would load Database directly and bypass the Vite
      // resolver that supplies its missing @firebase/app peer.
      nuxt.options.build.transpile.push(
        'firebase/database',
        '@firebase/database'
      )
    }
    extendViteConfig((viteInlineConfig) => {
      viteInlineConfig.resolve ??= {}
      viteInlineConfig.resolve.dedupe ??= []
      const clientDeps = [
        'firebase',
        'firebase/app',
        '@firebase/app',
        // NOTE: some of these do not seem to change anything
        'firebase/app-check',
        '@firebase/app-check',
        'firebase/firestore',
        '@firebase/firestore',
        'firebase/auth',
        '@firebase/auth',
        '@firebase/component',
      ]
      const adminDeps = [
        'firebase-admin/auth',
        'firebase-admin/app',
        'firebase-admin/app-check',
      ]
      // Layers with their own VueFire copy must share the app's injection keys.
      viteInlineConfig.resolve.dedupe.push('vuefire', ...clientDeps)

      viteInlineConfig.optimizeDeps ??= {}
      const exclude = (viteInlineConfig.optimizeDeps.exclude ??= [])
      // Older Nuxt versions don't exclude build.transpile entries. On a cold
      // start Vite can otherwise give the auth plugin and middleware separate
      // copies of VueFire's initial user state (#1625).
      if (!exclude.includes('vuefire')) exclude.push('vuefire')
      exclude.push(...clientDeps, ...adminDeps)

      viteInlineConfig.plugins ??= []
      viteInlineConfig.plugins.push(
        firebaseAdminCjsPlugin(),
        firebaseAdminExternalsPlugin()
      )
      if (databasePlugin) viteInlineConfig.plugins.push(databasePlugin)
      if (options.firestorePayload !== false) {
        const plugin = firestorePayloadPlugin()
        if (plugin) viteInlineConfig.plugins.push(plugin)
      }
    })
  },
})

// VueFire 3.3 has no Vite entry point. Keep its existing payload handlers.
function firestorePayloadPlugin() {
  const require = createRequire(import.meta.url)
  let entry: string
  try {
    entry = require.resolve('vuefire/vite')
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    if (code === 'ERR_PACKAGE_PATH_NOT_EXPORTED' || code === 'MODULE_NOT_FOUND')
      return
    throw error
  }
  return (require(entry) as typeof import('vuefire/vite')).VueFireVite()
}

// just to have autocomplete and errors
type VueFireModuleExportKeys = keyof Awaited<typeof import('vuefire')>
function addVueFireImports(
  imports: Array<{
    from: 'vuefire'
    name: VueFireModuleExportKeys
  }>
) {
  return addImports(imports)
}

function renderVueFirePluginTemplate(ssr: boolean, databaseId?: string) {
  // Older Core versions still work when the new option is omitted.
  const modules = databaseId
    ? `, modules: [_VueFireFirestore(${JSON.stringify(databaseId)}, nuxtApp._vuefireConnectFirestore)]`
    : ''
  const ssrBlock = ssr
    ? `
  // Nuxt's payload reducers interpret IDs like __v_isReactive as Vue flags.
  // Transport those maps as entries without changing the live cache.
  function transformMaps(state, transform) {
    function transformCache(cache, database) {
      let result = cache
      for (const key of Object.keys(cache || {})) {
        if (!key.endsWith('//map')) continue
        const value = transform(cache[key], JSON.stringify([database, key]))
        if (value === cache[key]) continue
        if (result === cache) result = { ...cache }
        result[key] = value
      }
      return result
    }
    if (state.databases) {
      const databases = Object.fromEntries(
        Object.entries(state.databases).map(([id, cache]) => [id, transformCache(cache, id)])
      )
      return { ...state, databases }
    }
    const f = transformCache(state.f)
    return f === state.f ? state : { ...state, f }
  }

  if (import.meta.server) {
    // collect the initial state scoped to this Vue app / request
    nuxtApp.payload.vuefire = useSSRInitialState(undefined, firebaseApp, nuxtApp.vueApp)
    // Let all app:rendered hooks filter the live default cache first.
    nuxtApp.hooks.afterEach(({ name }) => {
      if (name !== 'app:rendered') return
      let state = nuxtApp.payload.vuefire
      if (!state) return
      if (state.databases) {
        // A legacy filter can remove all Firestore data by deleting f.
        // Keep an empty slot for older clients without restoring the data.
        const payload = { ...state, f: {} }
        // A shallow copy also omits the alias. Check the currently registered store.
        const current = useSSRInitialState(undefined, firebaseApp, nuxtApp.vueApp)
        if (!Object.prototype.hasOwnProperty.call(current, 'f')) delete payload.databases
        state = payload
      }
      // A document's custom ssrKey can also end in //map, and its converter
      // can return a native Map. Record only the keys we actually encode.
      const encoded = new Set()
      const payload = transformMaps(state, (value, key) => {
        if (!value?.[Symbol.for('vuefire:collection-map')] ||
            !Object.keys(value).some((id) => id.startsWith('__'))) return value
        encoded.add(key)
        return new Map(Object.entries(value))
      })
      if (encoded.size) payload.collectionMapKeys = encoded
      nuxtApp.payload.vuefire = payload
    })
  } else if (nuxtApp.payload?.vuefire) {
    // hydrate the plugin state from nuxtApp.payload.vuefire
    const state = nuxtApp.payload.vuefire
    const encoded = state.collectionMapKeys
    if (encoded instanceof Set) {
      delete state.collectionMapKeys
      nuxtApp.payload.vuefire = transformMaps(state, (value, key) =>
        encoded.has(key) && value instanceof Map
          ? Object.preventExtensions(Object.assign(Object.create(null), Object.fromEntries(value)))
          : value
      )
    }
    useSSRInitialState(nuxtApp.payload.vuefire, firebaseApp, nuxtApp.vueApp)
  }`
    : ''

  return `import {
  VueFire,${databaseId ? '\n  _VueFireFirestore,' : ''}
  useSSRInitialState,
} from 'vuefire'
import { defineNuxtPlugin } from '#imports'

export default defineNuxtPlugin((nuxtApp) => {
  const firebaseApp = nuxtApp.$firebaseApp

  nuxtApp.vueApp.use(VueFire, { firebaseApp, _getAppContext: nuxtApp._vuefireGetAppContext${modules} })
${ssrBlock}
})
`
}

const VALID_AUTH_PERSISTENCE = new Set([
  'indexedDBLocal',
  'browserLocal',
  'browserSession',
  'inMemory',
])
const VALID_AUTH_POPUP_RESOLVER = new Set(['browser'])
const VALID_AUTH_ERROR_MAP = new Set(['debug', 'prod'])

function renderVueFireAuthClientPluginTemplate(
  authOptions: VueFireNuxtModuleOptionsResolved['auth']
) {
  const firebaseAuthImports: string[] = []
  const dependencyLines: string[] = []

  if (authOptions.errorMap) {
    if (!VALID_AUTH_ERROR_MAP.has(authOptions.errorMap)) {
      throw new Error(
        `[nuxt-vuefire]: Invalid auth.errorMap "${String(authOptions.errorMap)}"`
      )
    }
    const id = `${authOptions.errorMap}ErrorMap`
    firebaseAuthImports.push(id)
    dependencyLines.push(`errorMap: ${id},`)
  }

  if (authOptions.persistence) {
    const persistenceIds = authOptions.persistence.map((name) => {
      if (!VALID_AUTH_PERSISTENCE.has(name)) {
        throw new Error(
          `[nuxt-vuefire]: Invalid auth.persistence "${String(name)}"`
        )
      }
      return `${name}Persistence`
    })
    firebaseAuthImports.push(...persistenceIds)
    dependencyLines.push(
      `persistence: [\n        ${persistenceIds.join(',\n        ')},\n      ],`
    )
  }

  if (authOptions.popupRedirectResolver) {
    if (!VALID_AUTH_POPUP_RESOLVER.has(authOptions.popupRedirectResolver)) {
      throw new Error(
        `[nuxt-vuefire]: Invalid auth.popupRedirectResolver "${String(authOptions.popupRedirectResolver)}"`
      )
    }
    const id = `${authOptions.popupRedirectResolver}PopupRedirectResolver`
    firebaseAuthImports.push(id)
    // Vitest can load the Node SDK even when running this client plugin.
    dependencyLines.push(
      `...(typeof ${id} === 'function' ? { popupRedirectResolver: ${id} } : {}),`
    )
  }

  const firebaseImportBlock = firebaseAuthImports.length
    ? `import {\n  ${firebaseAuthImports.join(',\n  ')},\n} from 'firebase/auth'\n`
    : ''

  return `import { VueFireAuthWithDependencies, _VueFireAuthKey } from 'vuefire'
import { defineNuxtPlugin } from '#imports'
import { inject } from 'vue'
${firebaseImportBlock}
/**
 * Setups VueFireAuth for the client. This version creates some listeners that shouldn't be set on server.
 */
export default defineNuxtPlugin((nuxtApp) => {
  const firebaseApp = nuxtApp.$firebaseApp

  const tenantId = nuxtApp.$config.public.vuefire.authTenantId
  VueFireAuthWithDependencies({
    tenantId,
    initialUser: nuxtApp.payload.vuefireUser,
    dependencies: {
      ${dependencyLines.join('\n      ')}
    },
  })(firebaseApp, nuxtApp.vueApp)

  const firebaseAuth = nuxtApp.vueApp.runWithContext(() => inject(_VueFireAuthKey))
  if (tenantId !== undefined && firebaseAuth.tenantId !== tenantId) {
    throw new Error('[nuxt-vuefire]: Upgrade VueFire to use auth.tenantId.')
  }
  return { provide: { firebaseAuth } }
})
`
}

export type {
  NuxtVueFireAppCheckOptions,
  NuxtVueFireAppCheckOptionsReCaptchaV3,
  NuxtVueFireAppCheckOptionsReCaptchaEnterprise,
} from './runtime/app-check'

export type { VueFireNuxtModuleOptions } from './module/options'

/**
 * Type Extensions
 */

/**
 * Augments the Nuxt Runtime Config with the VueFire module options.
 */
interface VueFireRuntimeConfig {
  /**
   * Runtime config for the VueFire module.
   */
  vuefire?: {
    /**
     * Firebase Admin SDK Options passed to the Nuxt VueFire module
     * @internal
     */
    admin?: VueFireNuxtModuleOptionsResolved['admin']

    /**
     * Authentication options.
     * @internal
     */
    auth?: VueFireNuxtModuleOptionsResolved['auth']
  }
}

interface VueFirePublicRuntimeConfig {
  /**
   * Public Runtime config for the VueFire module.
   */
  vuefire?: {
    /**
     * Emulators to enable.
     *
     * @internal
     */
    emulators?: FirebaseEmulatorsToEnable

    /**
     * Firebase config to initialize the app.
     * @internal
     */
    config?: FirebaseOptions

    /** @internal */
    authTenantId?: string

    /**
     * AppCheck options.
     * @internal
     */
    appCheck?: VueFireNuxtModuleOptionsResolved['appCheck']
  }
}

declare module '@nuxt/schema' {
  export interface RuntimeConfig extends VueFireRuntimeConfig {}
  export interface PublicRuntimeConfig extends VueFirePublicRuntimeConfig {}
}

declare module '#app' {
  interface NuxtApp {
    /**
     * Firebase App instance.
     */
    $firebaseApp: FirebaseApp
    /**
     * Firebase Admin app. Only available on the server.
     */
    $firebaseAdminApp: FirebaseAdminApp
  }
}
declare module 'vue' {
  interface ComponentCustomProperties {
    /**
     * Firebase App instance.
     */
    $firebaseApp: FirebaseApp
    /**
     * Firebase Admin app. Only available on the server.
     */
    $firebaseAdminApp: FirebaseAdminApp
  }
}
