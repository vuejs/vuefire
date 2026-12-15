import { type App as AdminApp } from 'firebase-admin/app'
import { ensureAdminApp } from 'vuefire/server'
import { defineNuxtPlugin, useRequestEvent, useRuntimeConfig } from '#imports'

export default defineNuxtPlugin(() => {
  const event = useRequestEvent()
  const { vuefire } = useRuntimeConfig()

  const firebaseAdminApp = ensureAdminApp(vuefire?.admin?.options)

  // This runs while rendering a Nuxt app. Standalone Nitro API routes and
  // earlier server middleware cannot rely on this plugin having run.
  if (event) {
    event.context.firebaseApp = firebaseAdminApp
  }

  return {
    provide: {
      firebaseAdminApp,
    },
  }
})

// TODO: should the type extensions be added in a different way to the module?
declare module 'h3' {
  interface H3EventContext {
    /**
     * Firebase Admin app attached by the Nuxt SSR plugin during rendering.
     * @experimental This API is experimental and may change in future releases.
     */
    firebaseApp: AdminApp
  }
}
