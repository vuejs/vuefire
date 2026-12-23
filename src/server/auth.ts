import type { FirebaseApp } from 'firebase/app'
import { type User } from 'firebase/auth'
import type { DecodedIdToken, UserRecord } from 'firebase-admin/auth'
import { App, ref } from 'vue'
import { assertTenantId } from '../auth/tenant'
import { authFirebaseAppMap, authUserMap, _setInitialUser } from '../auth/user'
import { getGlobalScope } from '../globals'
import { type _Nullable } from '../shared'
import type { App as AdminApp } from 'firebase-admin/app'
import { getAuth as getAdminAuth } from 'firebase-admin/auth'
import { logger } from './logging'

// MUST be named `__session` to be kept in Firebase context, therefore this name is hardcoded
// https://firebase.google.com/docs/hosting/manage-cache#using_cookies
export const AUTH_COOKIE_NAME = '__session'

/**
 * Initializes the auth related data on the server.
 * @experimental This API is experimental and may change in future releases.
 */
export function VueFireAuthServer(
  firebaseApp: FirebaseApp,
  app: App<unknown>,
  initialUser: _Nullable<User>
) {
  const user = getGlobalScope(firebaseApp, app).run(() =>
    ref<_Nullable<User>>(initialUser)
  )!
  authUserMap.set(app, user)
  authFirebaseAppMap.set(app, firebaseApp)
  _setInitialUser(app, user)
}

/**
 * Creates a user object that is compatible with the client but will throw errors when its functions are used as they
 * shouldn't be called within in the server.
 *
 * @param userRecord - user data from firebase-admin
 */
export function createServerUser(
  userRecord: _Nullable<UserRecord>
): _Nullable<User> {
  if (!userRecord) return null
  const user = userRecord.toJSON() as UserRecord

  return {
    ...user,
    // these seem to be type mismatches within firebase source code
    tenantId: user.tenantId || null,
    displayName: user.displayName || null,
    photoURL: user.photoURL || null,
    email: user.email || null,
    phoneNumber: user.phoneNumber || null,

    delete: InvalidServerFunction('delete'),
    getIdToken: InvalidServerFunction('getIdToken'),
    getIdTokenResult: InvalidServerFunction('getIdTokenResult'),
    reload: InvalidServerFunction('reload'),
    toJSON: InvalidServerFunction('toJSON'),
    get isAnonymous() {
      return warnInvalidServerGetter('isAnonymous', false)
    },
    get refreshToken() {
      return warnInvalidServerGetter('refreshToken', '')
    },
    get providerId() {
      return warnInvalidServerGetter('providerId', '')
    },
  }
}

// function helpers to warn on wrong usage on server

/**
 * Creates a function that throws an error when called.
 *
 * @param name - name of the function
 */
function InvalidServerFunction(name: string) {
  return () => {
    throw new Error(
      `The function User.${name}() is not available on the server.`
    )
  }
}

/**
 * Creates a getter that warns when called and return a fallback value.
 *
 * @param name - name of the getter
 * @param value - value to return
 */

function warnInvalidServerGetter<T>(name: string, value: T) {
  console.warn(
    `The getter User.${name} is not available on the server. It will return ${String(
      value
    )}.`
  )
  return value
}

/**
 * Returns verified session claims or null for a missing, invalid or mismatched cookie.
 * Use the same tenant when looking up the user by UID.
 *
 * @param sessionCookie - token parsed from the cookie
 * @param adminApp - Firebase Admin App
 * @param checkRevoked - whether to check if the session cookie was revoked or the user was disabled
 * @param tenantId - tenant from trusted server configuration. Omit for project users only.
 * @throws TypeError if the configured tenant ID is invalid.
 */
export async function decodeSessionCookie(
  sessionCookie: string | undefined,
  adminApp: AdminApp,
  checkRevoked = true,
  tenantId?: string
): Promise<DecodedIdToken | null> {
  if (tenantId !== undefined) assertTenantId(tenantId)
  if (!sessionCookie) return null

  const adminAuth = getAdminAuth(adminApp)
  const auth =
    tenantId === undefined
      ? adminAuth
      : adminAuth.tenantManager().authForTenant(tenantId)
  try {
    logger.debug('Verifying session cookie')
    const claims = await auth.verifySessionCookie(sessionCookie, checkRevoked)
    // Project Auth can also verify a tenant cookie for a user with the same UID.
    return claims.firebase?.tenant === tenantId ? claims : null
  } catch {
    // Verification errors may contain a response body. Never log the token.
    logger.warn('Session verification failed. Rendering without a user.')
    return null
  }
}

/**
 * @deprecated Use `decodeSessionCookie` instead.
 */
export const decodeUserToken = decodeSessionCookie
