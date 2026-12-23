import { type FirebaseOptions, getApps, initializeApp } from 'firebase/app'
import type { User } from 'firebase/auth'
import type { DecodedIdToken } from 'firebase-admin/auth'
import { _stopGlobalScope } from 'vuefire/server'
import { assertTenantId } from '../auth/tenant'
import { DECODED_ID_TOKEN_SYMBOL } from '../constants'
import { appCache } from './lru-cache'
import { installAppContext } from './context.server'
import { defineNuxtPlugin, useRuntimeConfig } from '#imports'

/**
 * Initializes the app and provides it to others.
 */
export default defineNuxtPlugin((nuxtApp) => {
  const vuefire = useRuntimeConfig().public.vuefire!
  const config = vuefire.config!
  const tenantId = vuefire.auth?.tenantId
  if (tenantId !== undefined) assertTenantId(tenantId)

  const decodedToken = nuxtApp[
    // we cannot use a symbol to index
    DECODED_ID_TOKEN_SYMBOL as unknown as string
  ] as DecodedIdToken | null | undefined

  const uid =
    decodedToken?.firebase?.tenant === tenantId ? decodedToken?.uid : undefined
  const key = appKey(config, tenantId, uid)
  let firebaseApp = appCache.get(key)
  if (!firebaseApp) {
    // Keep the default guest app for its original project. Other sessions need
    // distinct SDK names even while an evicted app is still being disposed.
    const useDefault =
      !uid &&
      !tenantId &&
      !getApps().some(
        (app) => app.name === '[DEFAULT]' && appKey(app.options) !== key
      )
    firebaseApp = initializeApp(
      config,
      useDefault ? undefined : `auth:${crypto.randomUUID()}`
    )
    appCache.set(key, firebaseApp)
  }

  nuxtApp._vuefireGetAppContext = installAppContext(nuxtApp, firebaseApp)
  nuxtApp.hook('app:rendered', () => {
    _stopGlobalScope(nuxtApp.vueApp)
  })

  return {
    provide: {
      firebaseApp,
    },
  }
})

function appKey(config: FirebaseOptions, tenantId?: string, uid?: string) {
  // A project ID is optional in FirebaseOptions. Include the app and API key
  // so two Auth configurations without a project ID cannot share a session.
  return JSON.stringify([
    config.projectId,
    config.appId,
    config.apiKey,
    tenantId,
    uid,
  ])
}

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
