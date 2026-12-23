import type { FirebaseApp } from 'firebase/app'
import { debugErrorMap, prodErrorMap, type User } from 'firebase/auth'
import { _VueFireAuthInit } from 'vuefire'
import { defineNuxtPlugin, useRuntimeConfig } from '#imports'

export default defineNuxtPlugin((nuxtApp) => {
  const firebaseApp = nuxtApp.$firebaseApp as FirebaseApp
  const tenantId = useRuntimeConfig().public.vuefire?.auth?.tenantId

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
    throw new Error('[nuxt-vuefire] Auth tenants require VueFire 3.5 or later.')
  }

  return {
    provide: {
      firebaseAuth: auth,
    },
  }
})
