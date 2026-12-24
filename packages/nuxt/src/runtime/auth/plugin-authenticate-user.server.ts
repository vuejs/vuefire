import { signInWithCustomToken, type Auth, type User } from 'firebase/auth'
import type { DecodedIdToken } from 'firebase-admin/auth'
import type { FirebaseApp } from 'firebase/app'
import type { App as AdminApp } from 'firebase-admin/app'
import { setResponseHeader, type H3Event } from 'h3'
import { markRaw } from 'vue'
import { VueFireAuthServer } from 'vuefire/server'
import { DECODED_ID_TOKEN_SYMBOL, UserSymbol } from '../constants'
import { logger } from '../logging'
import { getSessionAuth } from './session-auth'
import { defineNuxtPlugin, useRequestEvent } from '#imports'

/**
 * Setups the auth state based on the cookie.
 */
export default defineNuxtPlugin(async (nuxtApp) => {
  const event = useRequestEvent()
  const firebaseApp = nuxtApp.$firebaseApp as FirebaseApp
  const auth = nuxtApp.$firebaseAuth as Auth

  const decodedToken = nuxtApp[
    // we cannot use a symbol to index
    DECODED_ID_TOKEN_SYMBOL as unknown as string
  ] as DecodedIdToken | null | undefined

  const uid = decodedToken?.uid
  const tenantId = auth.tenantId ?? undefined
  const matchesSession = (user: User | null) =>
    user?.uid === uid && (user?.tenantId ?? undefined) === tenantId
  let user: User | null = null

  // this is also undefined if the user hasn't enabled the session cookie option
  if (uid && decodedToken.firebase?.tenant === tenantId) {
    // reauthenticate if the user is not the same (e.g. invalidated)
    if (!matchesSession(auth.currentUser)) {
      try {
        // A uid only comes from a decoded session cookie, which requires the admin app. Without credentials or
        // emulators there is no admin app, so it must not be read on anonymous requests.
        const adminAuth = getSessionAuth(
          nuxtApp.$firebaseAdminApp as AdminApp,
          tenantId
        )
        // Custom-token sign-in can recreate a deleted tenant account.
        if (tenantId) {
          const cookie = nuxtApp.$config.vuefire?.auth?.sessionCookie
          if (typeof cookie === 'object' && cookie.checkRevoked === false) {
            await adminAuth.getUser(uid)
          }
        }
        const customToken = await adminAuth.createCustomToken(uid)
        await signInWithCustomToken(auth, customToken)
        if (!matchesSession(auth.currentUser)) {
          throw new Error('Unexpected Firebase session')
        }
      } catch {
        logger.error('Server authentication failed')
        VueFireAuthServer(firebaseApp, nuxtApp.vueApp, null)
        return
      }
    }

    user = auth.currentUser
    // Custom-token sign-in loses the anonymous flag. Restore it from the
    // verified session without changing the SDK user cached for this UID.
    if (user && decodedToken.firebase?.sign_in_provider === 'anonymous') {
      user = anonymousSessionUser(user)
    }

    nuxtApp[
      // we cannot use a symbol to index
      UserSymbol as unknown as string
    ] = user
    // Hydrates only non-secret user profile fields (never stsTokenManager / apiKey)
    nuxtApp.payload.vuefireUser = serializeUserForSSR(user)
    if (event) {
      // expose the user to requests
      // FIXME: should be doable in nitro server routes too
      // use addServerPlugin
      event.context.user = user
      // Prevent shared caches from storing authenticated SSR HTML
      setResponseHeader(event as H3Event, 'cache-control', 'private, no-store')
    }
  }

  // logger.debug('setting up user for app', firebaseApp.name, user?.uid)

  // provide the user data to the app during ssr
  VueFireAuthServer(firebaseApp, nuxtApp.vueApp, user)
})

function anonymousSessionUser(user: User): User {
  // Modular helpers such as reload(user) unwrap _delegate. Keep Vue from
  // wrapping it again, since Firebase compares it to auth.currentUser by identity.
  const view = Object.create(Object.getPrototypeOf(user), {
    _delegate: { value: user },
    isAnonymous: { value: true, enumerable: true },
  })
  // Keep SDK operations on the original user. Let toJSON read the session flag.
  for (const method of [
    'getIdToken',
    'getIdTokenResult',
    'reload',
    'delete',
  ] as const) {
    Object.defineProperty(view, method, { value: user[method].bind(user) })
  }
  // Expose the current profile, including fields updated by reload().
  for (const key of Object.keys(user)) {
    if (Object.hasOwn(view, key)) continue
    Object.defineProperty(view, key, {
      enumerable: true,
      get: () => Reflect.get(user, key),
    })
  }
  return markRaw(view)
}

function serializeUserForSSR(user: User | null) {
  if (!user) return undefined
  return {
    uid: user.uid,
    email: user.email,
    emailVerified: user.emailVerified,
    displayName: user.displayName,
    isAnonymous: user.isAnonymous,
    photoURL: user.photoURL,
    phoneNumber: user.phoneNumber,
    tenantId: user.tenantId,
    providerId: user.providerId,
    providerData: Array.isArray(user.providerData)
      ? user.providerData.map((info) => ({
          uid: info.uid,
          displayName: info.displayName,
          email: info.email,
          phoneNumber: info.phoneNumber,
          photoURL: info.photoURL,
          providerId: info.providerId,
        }))
      : [],
    metadata: user.metadata
      ? {
          creationTime: user.metadata.creationTime,
          lastSignInTime: user.metadata.lastSignInTime,
        }
      : {},
  }
}
