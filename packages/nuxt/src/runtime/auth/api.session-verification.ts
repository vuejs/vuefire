import { getAuth as getAdminAuth } from 'firebase-admin/auth'
import {
  readBody,
  setCookie,
  assertMethod,
  defineEventHandler,
  deleteCookie,
  setResponseStatus,
} from 'h3'
import { useRuntimeConfig } from 'nitropack/runtime'
import { ensureAdminApp } from 'vuefire/server'
import { logger } from '../logging'

/**
 * Setups an API endpoint to be used by the client to mint a cookie based auth session.
 */
export default defineEventHandler(async (event) => {
  assertMethod(event, 'POST')
  const { token } = await readBody<{ token?: string }>(event)
  const runtimeConfig = useRuntimeConfig()
  const sessionCookie = runtimeConfig.vuefire?.auth?.sessionCookie
  const cookieOptions =
    typeof sessionCookie === 'object' ? sessionCookie : undefined
  const path = cookieOptions?.path ?? '/'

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
    verifiedIdToken = token ? await adminAuth.verifyIdToken(token) : null
  } catch (error) {
    if (
      !error ||
      typeof error !== 'object' ||
      !('code' in error) ||
      !INVALID_TOKEN_CODES.has(String(error.code))
    ) {
      throw error
    }
    deleteCookie(event, AUTH_COOKIE_NAME, { path })
    setResponseStatus(event, 401)
    return ''
  }

  if (verifiedIdToken) {
    if (new Date().getTime() / 1_000 - verifiedIdToken.iat > ID_TOKEN_MAX_AGE) {
      setResponseStatus(event, 301)
    } else {
      const cookie = await adminAuth
        .createSessionCookie(token!, { expiresIn: AUTH_COOKIE_MAX_AGE * 1_000 })
        .catch((e: any) => {
          logger.error('Error minting the cookie', e)
        })
      if (cookie) {
        // logger.debug(`minted a session cookie for user ${verifiedIdToken.uid}`)
        setCookie(event, AUTH_COOKIE_NAME, cookie, {
          maxAge: AUTH_COOKIE_MAX_AGE,
          secure: true,
          httpOnly: true,
          sameSite: 'lax',
          ...cookieOptions,
          path,
        })
        setResponseStatus(event, 201)
        return ''
      } else {
        setResponseStatus(event, 401)
        return ''
      }
    }
  } else {
    // logger.debug('deleting the session cookie')
    deleteCookie(event, AUTH_COOKIE_NAME, { path })
    setResponseStatus(event, 204)
  }

  // empty response
  return ''
})

// these must be within this file because the handler gets inlined in dev mode
const ID_TOKEN_MAX_AGE = 5 * 60
const INVALID_TOKEN_CODES = new Set([
  'auth/argument-error',
  'auth/invalid-id-token',
  'auth/id-token-expired',
  'auth/id-token-revoked',
])
// in seconds, like the cookie's maxAge; createSessionCookie() takes milliseconds
const AUTH_COOKIE_MAX_AGE = 60 * 60 * 24 * 5
// MUST be named session to be kept
// https://firebase.google.com/docs/hosting/manage-cache#using_cookies
const AUTH_COOKIE_NAME = '__session'
