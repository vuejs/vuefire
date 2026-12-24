import { hash } from 'node:crypto'
import { decodeSessionCookie, AUTH_COOKIE_NAME } from 'vuefire/server'
import { getCookie, getHeader, setResponseHeader, type H3Event } from 'h3'
import { sessionAdminApp } from '../admin/session'
import { DECODED_ID_TOKEN_SYMBOL } from '../constants'
import { logger } from '../logging'
import { defineNuxtPlugin, useRequestEvent, useRuntimeConfig } from '#imports'

/**
 * Decodes the user token if any. Should only be added on the server and before the firebase/app
 */
export default defineNuxtPlugin(async (nuxtApp) => {
  const event = useRequestEvent()
  const cookie = event && getCookie(event as H3Event, AUTH_COOKIE_NAME)
  // A path-scoped cookie may reach the rendered page but not the session
  // endpoint. Only report whether the browser still has the same cookie.
  if (event?.method === 'HEAD') {
    const expected = getHeader(event as H3Event, 'x-vuefire-check-session')
    if (expected) {
      setResponseHeader(event as H3Event, 'cache-control', 'private, no-store')
      setResponseHeader(
        event as H3Event,
        'x-vuefire-session-match',
        cookie && hash('sha256', cookie) === expected ? '1' : '0'
      )
    }
  }
  const runtimeConfig = useRuntimeConfig()
  const sessionCookie = runtimeConfig.vuefire?.auth?.sessionCookie
  const tenantId = runtimeConfig.public.vuefire?.auth?.tenantId
  const projectId = runtimeConfig.public.vuefire?.config?.projectId
  const checkRevoked =
    !sessionCookie ||
    typeof sessionCookie !== 'object' ||
    sessionCookie.checkRevoked !== false

  let decodedToken = null
  if (cookie) {
    try {
      const adminApp = sessionAdminApp(
        projectId,
        runtimeConfig.vuefire?.admin?.options
      )
      decodedToken = await decodeSessionCookie(
        cookie,
        adminApp,
        checkRevoked,
        tenantId
      )
    } catch {
      // Runtime overrides can invalidate session configuration after setup.
      logger.error(
        'Session verification unavailable. Rendering without a user.'
      )
    }
  }

  // Core 3.4 ignores the tenant argument and can return a tenant cookie for project Auth.
  nuxtApp[
    // we cannot use symbol to index
    DECODED_ID_TOKEN_SYMBOL as unknown as string
  ] =
    (!projectId || decodedToken?.aud === projectId) &&
    decodedToken?.firebase?.tenant === tenantId
      ? decodedToken
      : null
})
