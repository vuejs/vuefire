import { type FirebaseApp, initializeApp } from 'firebase/app'
import type { User } from 'firebase/auth'
import type { DecodedIdToken } from 'firebase-admin/auth'
import type { H3Event } from 'h3'
import { _stopGlobalScope } from 'vuefire/server'
import { logger } from '../logging'
import { DECODED_ID_TOKEN_SYMBOL } from '../constants'
import { appCache, retainApp } from './lru-cache'
import { installAppContext } from './context.server'
import { defineNuxtPlugin, useRuntimeConfig } from '#imports'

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
  const release = retainApp(key, firebaseApp)
  const event = nuxtApp.ssrContext?.event as H3Event | undefined
  const response = event?.node?.res
  let interrupted = false
  // A disconnect or a cached response can leave Vue rendering in the background.
  response?.once?.('close', () => {
    if (response.writableFinished || interrupted) release()
  })
  nuxtApp.hooks.afterEach(({ name }) => {
    if (name === 'app:rendered') release()
    // Errors and redirects can skip app:rendered. Wait for the response
    // when possible, since Nuxt may still render an error page.
    if (name === 'app:error' || name === 'app:redirected') {
      interrupted = true
      if (!response?.once || response.closed || response.destroyed) release()
    }
  })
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
