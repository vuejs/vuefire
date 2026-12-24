import { Buffer } from 'node:buffer'
import { hash } from 'node:crypto'
import { getAuth as getAdminAuth } from 'firebase-admin/auth'
import {
  readBody,
  setCookie,
  assertMethod,
  defineEventHandler,
  deleteCookie,
  getCookie,
  getHeader,
  getRequestURL,
  setResponseStatus,
  type H3Event,
} from 'h3'
import { useRuntimeConfig } from 'nitropack/runtime'
import { sessionAdminApp } from '../admin/session'
import { logger } from '../logging'
import { assertTenantId } from './tenant'

/**
 * Setups an API endpoint to be used by the client to mint a cookie based auth session.
 */
export default defineEventHandler(async (event) => {
  assertMethod(event, 'POST')
  if (!isSameOriginJsonPost(event)) {
    setResponseStatus(event, 403)
    return ''
  }
  const body = await readBody<
    { token?: unknown; sessionToClear?: unknown } | undefined
  >(event)
  const token =
    body && typeof body === 'object' && !Array.isArray(body)
      ? body.token
      : undefined
  const runtimeConfig = useRuntimeConfig()
  const sessionCookie = runtimeConfig.vuefire?.auth?.sessionCookie
  const {
    checkRevoked: _checkRevoked,
    endpoint: _endpoint,
    maxAge,
    ...cookieAttributes
  } = typeof sessionCookie === 'object' ? sessionCookie : {}
  const deleteCookieOptions = {
    secure: true,
    httpOnly: true,
    sameSite: 'lax' as const,
    ...cookieAttributes,
    path: cookieAttributes.path ?? '/',
  }

  // A redirect probe must never modify another tab's cookie, even when
  // the body is missing the token that a regular POST omits on sign-out.
  const verifyOnly = getHeader(event, 'x-vuefire-verify-only') === '1'
  if (
    getHeader(event, 'x-vuefire-clear-session') === '1' &&
    (token !== undefined ||
      typeof body?.sessionToClear !== 'string' ||
      !body.sessionToClear)
  ) {
    setResponseStatus(event, 400)
    return ''
  }
  if (typeof token !== 'string' || !token) {
    if (!verifyOnly) {
      // A failed redirect must not sign out a session replaced since SSR.
      const cookie = getCookie(event, AUTH_COOKIE_NAME)
      if (
        body?.sessionToClear === undefined ||
        (cookie && hash('sha256', cookie) === body.sessionToClear)
      ) {
        deleteCookie(event, AUTH_COOKIE_NAME, deleteCookieOptions)
      }
    }
    setResponseStatus(event, !verifyOnly && token === undefined ? 204 : 401)
    return ''
  }

  const tenantId = runtimeConfig.public.vuefire?.auth?.tenantId
  const projectId = runtimeConfig.public.vuefire?.config?.projectId
  let auth
  let verifiedIdToken
  try {
    if (tenantId !== undefined) assertTenantId(tenantId)
    const adminApp = sessionAdminApp(
      projectId,
      runtimeConfig.vuefire?.admin?.options
    )
    const adminAuth = getAdminAuth(adminApp)
    auth =
      tenantId === undefined
        ? adminAuth
        : adminAuth.tenantManager().authForTenant(tenantId)
    verifiedIdToken = await auth.verifyIdToken(token, true)
  } catch (error) {
    if (!isInvalidIdTokenError(error)) {
      logger.error('ID token verification failed')
      setResponseStatus(event, 500)
      return ''
    }
    // An older tab can still refresh a previous tenant after a deployment.
    // Its response must not expire the current tenant's cookie.
    if (
      !verifyOnly &&
      error.code !== 'auth/mismatching-tenant-id' &&
      !(
        PRE_TENANT_CHECK_ERRORS.has(error.code) &&
        claimsAnotherTenant(token, tenantId)
      )
    ) {
      deleteCookie(event, AUTH_COOKIE_NAME, deleteCookieOptions)
    }
    setResponseStatus(event, 401)
    return ''
  }

  // The SDK can infer its project from credentials without exposing it in app.options.
  if (
    (projectId && verifiedIdToken.aud !== projectId) ||
    verifiedIdToken.firebase?.tenant !== tenantId
  ) {
    setResponseStatus(event, 401)
    return ''
  }
  if (Date.now() / 1_000 - verifiedIdToken.iat > ID_TOKEN_MAX_AGE) {
    if (!verifyOnly) deleteCookie(event, AUTH_COOKIE_NAME, deleteCookieOptions)
    setResponseStatus(event, 401)
    return ''
  }

  const cookie = await auth
    .createSessionCookie(token, { expiresIn: AUTH_COOKIE_MAX_AGE * 1_000 })
    .catch(() => {
      logger.error('Error minting the cookie')
    })
  if (!cookie) {
    setResponseStatus(event, 500)
    return ''
  }
  if (!verifyOnly) {
    setCookie(event, AUTH_COOKIE_NAME, cookie, {
      maxAge: maxAge ?? AUTH_COOKIE_MAX_AGE,
      ...deleteCookieOptions,
    })
  }
  setResponseStatus(event, 201)
  return ''
})

// these must be within this file because the handler gets inlined in dev mode
function isSameOriginJsonPost(event: H3Event): boolean {
  const contentType = getHeader(event, 'content-type') || ''
  const mediaType = contentType.toLowerCase().split(';')[0]?.trim()
  if (mediaType !== 'application/json') {
    return false
  }

  // Browsers set this header themselves. Unlike the origin, it doesn't depend on what a proxy forwards.
  const secFetchSite = getHeader(event, 'sec-fetch-site')?.toLowerCase().trim()
  if (secFetchSite) {
    return secFetchSite === 'same-origin'
  }

  const source = getHeader(event, 'origin') || getHeader(event, 'referer')
  if (!source) {
    return true
  }
  try {
    return (
      new URL(source).origin ===
      getRequestURL(event, { xForwardedHost: true, xForwardedProto: true })
        .origin
    )
  } catch {
    return false
  }
}

// Admin can reject an expired token or fail account checks before comparing
// tenants. This untrusted hint can only suppress deletion after rejection.
// Never use it to select an Auth instance or accept a session.
function claimsAnotherTenant(token: string, tenantId?: string): boolean {
  const payload = token.split('.', 2)[1]
  if (!payload) return false
  try {
    const { firebase } = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    )
    return (
      firebase !== null &&
      typeof firebase === 'object' &&
      !Array.isArray(firebase) &&
      (firebase.tenant === undefined || typeof firebase.tenant === 'string') &&
      firebase.tenant !== tenantId
    )
  } catch {
    return false
  }
}

const ID_TOKEN_MAX_AGE = 5 * 60
const PRE_TENANT_CHECK_ERRORS = new Set([
  'auth/id-token-expired',
  'auth/id-token-revoked',
  'auth/user-disabled',
  'auth/user-not-found',
])
const INVALID_TOKEN_CODES = new Set([
  ...PRE_TENANT_CHECK_ERRORS,
  'auth/invalid-id-token',
  'auth/mismatching-tenant-id',
])
// The Admin SDK uses auth/argument-error for both invalid tokens and key-fetch failures.
// Only its token validation messages are safe to treat as a rejected token.
const INVALID_TOKEN_ARGUMENT_MESSAGE =
  /^(?:Decoding Firebase ID token failed\.|Firebase ID token has |verifyIdToken\(\) expects an ID token, but was given )/

function isInvalidIdTokenError(error: unknown): error is { code: string } {
  if (
    !error ||
    typeof error !== 'object' ||
    !('code' in error) ||
    typeof error.code !== 'string'
  )
    return false

  return (
    INVALID_TOKEN_CODES.has(error.code) ||
    (error.code === 'auth/argument-error' &&
      'message' in error &&
      typeof error.message === 'string' &&
      INVALID_TOKEN_ARGUMENT_MESSAGE.test(error.message))
  )
}

// in seconds, like the cookie's maxAge; createSessionCookie() takes milliseconds
const AUTH_COOKIE_MAX_AGE = 60 * 60 * 24 * 5
// MUST be named session to be kept
// https://firebase.google.com/docs/hosting/manage-cache#using_cookies
const AUTH_COOKIE_NAME = '__session'
