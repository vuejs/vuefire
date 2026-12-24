import { type FirebaseApp, initializeApp } from 'firebase/app'
import type { User } from 'firebase/auth'
import type { DecodedIdToken } from 'firebase-admin/auth'
import { _stopGlobalScope } from 'vuefire/server'
import { logger } from '../logging'
import { DECODED_ID_TOKEN_SYMBOL } from '../constants'
import { appCache, retainApp } from './lru-cache'
import { installAppContext } from './context.server'
import { defineNuxtPlugin, useRuntimeConfig } from '#imports'

// An abandoned stream can skip all remaining Nuxt hooks. The release
// callback holds the Firebase app, never the Nuxt app being collected.
const abandonedRenders =
  typeof FinalizationRegistry === 'function'
    ? new FinalizationRegistry<() => void>((release) => release())
    : undefined

/**
 * Initializes the app and provides it to others.
 */
export default defineNuxtPlugin((nuxtApp) => {
  const runtimeConfig = useRuntimeConfig()

  const decodedToken = nuxtApp[
    // we cannot use a symbol to index
    DECODED_ID_TOKEN_SYMBOL as unknown as string
  ] as DecodedIdToken | null | undefined

  const uid = decodedToken?.uid

  const { config, authTenantId } = runtimeConfig.public.vuefire!
  // An older tenant session must not sign out a newer login for the same UID.
  const key = JSON.stringify([
    config!.projectId,
    authTenantId,
    uid,
    authTenantId ? decodedToken?.auth_time : undefined,
  ])
  let firebaseApp = appCache.get(key)
  if (!firebaseApp) {
    // A previous app with this key may still be disposing.
    const name =
      uid || authTenantId
        ? `auth:${uid ?? 'guest'}:${Math.random().toString(36).slice(2)}`
        : undefined
    firebaseApp = initializeApp(config!, name)
    appCache.set(key, firebaseApp)
  }
  // The response may finish while Vue is still rendering. Only retain apps
  // when we can also release them if Nuxt skips app:rendered.
  if (abandonedRenders) {
    const release = retainApp(key, firebaseApp)
    abandonedRenders.register(nuxtApp, release, release)
    nuxtApp.hooks.afterEach(({ name }) => {
      if (name !== 'app:rendered') return
      abandonedRenders.unregister(release)
      release()
    })
  }
  logger.debug('Using Firebase app', firebaseApp.name)

  nuxtApp._vuefireGetAppContext = installAppContext(nuxtApp, firebaseApp)
  nuxtApp.hook('app:rendered', () => {
    _stopGlobalScope(nuxtApp.vueApp)
  })

  return {
    provide: {
      firebaseApp: firebaseApp satisfies FirebaseApp,
    },
  }
})

// TODO: should the type extensions be added in a different way to the module?
declare module 'h3' {
  interface H3EventContext {
    /**
     * Firebase Admin User Record. `null` if the user is not logged in or their token is no longer valid and requires a
     * refresh.
     * @experimental This API is experimental and may change in future releases.
     */
    user: User | null
  }
}
