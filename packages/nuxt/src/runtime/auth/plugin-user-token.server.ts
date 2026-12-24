import type { App as AdminApp } from 'firebase-admin/app'
import { decodeSessionCookie, AUTH_COOKIE_NAME } from 'vuefire/server'
import { getCookie, type H3Event } from 'h3'
import { DECODED_ID_TOKEN_SYMBOL } from '../constants'
import { defineNuxtPlugin, useRequestEvent, useRuntimeConfig } from '#imports'

/**
 * Decodes the user token if any. Should only be added on the server and before the firebase/app
 */
export default defineNuxtPlugin(async (nuxtApp) => {
  const event = useRequestEvent()
  const adminApp = nuxtApp.$firebaseAdminApp as AdminApp
  const runtimeConfig = useRuntimeConfig()
  const { authTenantId, config } = runtimeConfig.public.vuefire!
  const sessionCookie = runtimeConfig.vuefire?.auth?.sessionCookie
  // Verify tenant sessions before selecting a cached app by UID.
  const checkRevoked =
    authTenantId !== undefined ||
    !sessionCookie ||
    typeof sessionCookie !== 'object' ||
    sessionCookie.checkRevoked !== false

  const decodedToken = event
    ? await decodeSessionCookie(
        getCookie(event as H3Event, AUTH_COOKIE_NAME),
        adminApp,
        checkRevoked,
        authTenantId
      )
    : null

  // Older Core versions can also accept a tenant cookie at project level.
  const matches =
    decodedToken &&
    decodedToken.firebase?.tenant === authTenantId &&
    (!config?.projectId || decodedToken.aud === config.projectId)
  nuxtApp[
    // we cannot use symbol to index
    DECODED_ID_TOKEN_SYMBOL as unknown as string
  ] = matches ? decodedToken : null
})
