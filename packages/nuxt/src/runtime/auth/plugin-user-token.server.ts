import { decodeSessionCookie, AUTH_COOKIE_NAME } from 'vuefire/server'
import { getCookie, type H3Event } from 'h3'
import { provideAdminApp } from '../admin/provide'
import { sessionAdminApp } from '../admin/session'
import { DECODED_ID_TOKEN_SYMBOL } from '../constants'
import { defineNuxtPlugin, useRequestEvent, useRuntimeConfig } from '#imports'

/**
 * Decodes the user token if any. Should only be added on the server and before the firebase/app
 */
export default defineNuxtPlugin(async (nuxtApp) => {
  const event = useRequestEvent()
  const runtimeConfig = useRuntimeConfig()
  const adminApp = sessionAdminApp(
    runtimeConfig.public.vuefire?.config?.projectId,
    runtimeConfig.vuefire?.admin?.options
  )
  const sessionCookie = runtimeConfig.vuefire?.auth?.sessionCookie
  const tenantId = runtimeConfig.public.vuefire?.auth?.tenantId
  const checkRevoked =
    !sessionCookie ||
    typeof sessionCookie !== 'object' ||
    sessionCookie.checkRevoked !== false

  const decodedToken = event
    ? await decodeSessionCookie(
        getCookie(event as H3Event, AUTH_COOKIE_NAME),
        adminApp,
        checkRevoked,
        tenantId
      )
    : null

  // Core 3.4 ignores the tenant argument and can return a tenant cookie for project Auth.
  nuxtApp[
    // we cannot use symbol to index
    DECODED_ID_TOKEN_SYMBOL as unknown as string
  ] = decodedToken?.firebase?.tenant === tenantId ? decodedToken : null
  return provideAdminApp(event, adminApp)
})
