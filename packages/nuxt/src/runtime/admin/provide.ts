import type { App as AdminApp } from 'firebase-admin/app'
import type { H3Event } from 'h3'

export function provideAdminApp(
  event: H3Event | undefined,
  firebaseAdminApp: AdminApp
) {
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
}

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
