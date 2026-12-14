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
  const sessionCookie = useRuntimeConfig().vuefire?.auth?.sessionCookie
  const checkRevoked =
    !sessionCookie ||
    typeof sessionCookie !== 'object' ||
    sessionCookie.checkRevoked !== false

  const decodedToken = event
    ? await decodeSessionCookie(
        getCookie(event as H3Event, AUTH_COOKIE_NAME),
        adminApp,
        checkRevoked
      )
    : null

  nuxtApp[
    // we cannot use symbol to index
    DECODED_ID_TOKEN_SYMBOL as unknown as string
  ] = decodedToken
})
