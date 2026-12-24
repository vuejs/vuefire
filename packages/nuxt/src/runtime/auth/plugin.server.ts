import type { FirebaseApp } from 'firebase/app'
import { debugErrorMap, prodErrorMap, type User } from 'firebase/auth'
import { _VueFireAuthInit } from 'vuefire'
import { defineNuxtPlugin, useRuntimeConfig } from '#imports'

/**
 * Initialize Auth before connecting emulators and signing in on the server.
 */
export default defineNuxtPlugin((nuxtApp) => {
  const firebaseApp = nuxtApp.$firebaseApp as FirebaseApp
  const tenantId = useRuntimeConfig().public.vuefire?.authTenantId

  const [_user, auth] = _VueFireAuthInit(
    firebaseApp,
    nuxtApp.vueApp,
    nuxtApp.payload.vuefireUser as User | undefined,
    {
      errorMap:
        process.env.NODE_ENV === 'production' ? prodErrorMap : debugErrorMap,
    },
    undefined,
    tenantId
  )
  if (tenantId !== undefined && auth.tenantId !== tenantId) {
    throw new Error('[nuxt-vuefire]: Upgrade VueFire to use auth.tenantId.')
  }

  return {
    provide: {
      firebaseAuth: auth,
    },
  }
})
