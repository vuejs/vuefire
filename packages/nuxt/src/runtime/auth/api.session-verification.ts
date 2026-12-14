import { getAuth as getAdminAuth } from 'firebase-admin/auth'
import {
  readBody,
  setCookie,
  assertMethod,
  defineEventHandler,
  deleteCookie,
  getHeader,
  getRequestURL,
  setResponseStatus,
  type H3Event,
} from 'h3'
import { useRuntimeConfig } from 'nitropack/runtime'
import { ensureAdminApp } from 'vuefire/server'
import { logger } from '../logging'

/**
 * Setups an API endpoint to be used by the client to mint a cookie based auth session.
 */
export default defineEventHandler(async (event) => {
  assertMethod(event, 'POST')
  if (!isSameOriginJsonPost(event)) {
    setResponseStatus(event, 403)
    return ''
  }
  const body = await readBody<{ token?: unknown } | undefined>(event)
  const token =
    body && typeof body === 'object' && !Array.isArray(body)
      ? body.token
      : undefined
  const runtimeConfig = useRuntimeConfig()
  const sessionCookie = runtimeConfig.vuefire?.auth?.sessionCookie
  const {
    checkRevoked: _checkRevoked,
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

  if (token !== undefined && (typeof token !== 'string' || !token)) {
    deleteCookie(event, AUTH_COOKIE_NAME, deleteCookieOptions)
    setResponseStatus(event, 401)
    return ''
  }

  const adminApp = ensureAdminApp(
    {
      // NOTE: ensured by the module
      projectId: runtimeConfig.public.vuefire!.config!.projectId,
      ...runtimeConfig.vuefire?.admin?.options,
    },
    'session-verification'
  )
  const adminAuth = getAdminAuth(adminApp)

  logger.debug(token ? 'Verifying the token' : 'Deleting the session cookie')
  let verifiedIdToken
  try {
    verifiedIdToken = token ? await adminAuth.verifyIdToken(token, true) : null
  } catch (error) {
    if (!isInvalidIdTokenError(error)) {
      logger.error('ID token verification failed')
      setResponseStatus(event, 500)
      return ''
    }
    deleteCookie(event, AUTH_COOKIE_NAME, deleteCookieOptions)
    setResponseStatus(event, 401)
    return ''
  }

  if (verifiedIdToken) {
    if (new Date().getTime() / 1_000 - verifiedIdToken.iat > ID_TOKEN_MAX_AGE) {
      deleteCookie(event, AUTH_COOKIE_NAME, deleteCookieOptions)
      setResponseStatus(event, 401)
      return ''
    } else {
      const cookie = await adminAuth
        .createSessionCookie(token!, { expiresIn: AUTH_COOKIE_MAX_AGE * 1_000 })
        .catch(() => {
          logger.error('Error minting the cookie')
        })
      if (cookie) {
        // logger.debug(`minted a session cookie for user ${verifiedIdToken.uid}`)
        setCookie(event, AUTH_COOKIE_NAME, cookie, {
          maxAge: maxAge ?? AUTH_COOKIE_MAX_AGE,
          ...deleteCookieOptions,
        })
        setResponseStatus(event, 201)
        return ''
      } else {
        setResponseStatus(event, 500)
        return ''
      }
    }
  } else {
    // logger.debug('deleting the session cookie')
    deleteCookie(event, AUTH_COOKIE_NAME, deleteCookieOptions)
    setResponseStatus(event, 204)
  }

  // empty response
  return ''
})

// these must be within this file because the handler gets inlined in dev mode
function isSameOriginJsonPost(event: H3Event): boolean {
  const contentType = getHeader(event, 'content-type') || ''
  const mediaType = contentType.toLowerCase().split(';')[0]?.trim()
  if (mediaType !== 'application/json') {
    return false
  }

  const secFetchSite = getHeader(event, 'sec-fetch-site')?.toLowerCase().trim()
  if (secFetchSite && secFetchSite !== 'same-origin') {
    return false
  }

  const origin = getHeader(event, 'origin')?.trim()
  const referer = getHeader(event, 'referer')?.trim()
  if (origin || referer) {
    const expectedOrigin = getRequestURL(event, {
      xForwardedHost: true,
      xForwardedProto: true,
    }).origin
    if (origin) {
      try {
        if (new URL(origin).origin !== expectedOrigin) {
          return false
        }
      } catch {
        return false
      }
    } else if (referer) {
      try {
        if (new URL(referer).origin !== expectedOrigin) {
          return false
        }
      } catch {
        return false
      }
    }
  }

  return true
}

const ID_TOKEN_MAX_AGE = 5 * 60
const INVALID_TOKEN_CODES = new Set([
  'auth/invalid-id-token',
  'auth/id-token-expired',
  'auth/id-token-revoked',
  'auth/user-disabled',
  'auth/user-not-found',
])
// The Admin SDK uses auth/argument-error for both invalid tokens and key-fetch failures.
// Only its token validation messages are safe to treat as a rejected token.
const INVALID_TOKEN_ARGUMENT_MESSAGE =
  /^(?:Decoding Firebase ID token failed\.|Firebase ID token has |verifyIdToken\(\) expects an ID token, but was given )/

function isInvalidIdTokenError(error: unknown): boolean {
  if (!error || typeof error !== 'object' || !('code' in error)) return false

  return (
    INVALID_TOKEN_CODES.has(String(error.code)) ||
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
