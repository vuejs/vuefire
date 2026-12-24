import {
  getAdditionalUserInfo,
  signInWithCustomToken,
  type Auth,
  type User,
} from 'firebase/auth'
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

// Requests sharing a tenant app must wait for sign-in and any rollback.
const tenantSignIns = new WeakMap<Auth, Promise<void>>()

async function signInForSSR(
  auth: Auth,
  adminApp: AdminApp,
  session: DecodedIdToken,
  tenantId?: string
) {
  const customToken = await getSessionAuth(
    adminApp,
    tenantId
  ).createCustomToken(session.uid)
  const credential = await signInWithCustomToken(auth, customToken)
  // A previous sign-in may have recreated the account after cookie verification.
  if (
    tenantId &&
    (getAdditionalUserInfo(credential)?.isNewUser ||
      createdAfterLogin(credential.user, session.auth_time))
  ) {
    if (auth.currentUser === credential.user) await auth.signOut()
    throw new Error('Unexpected new tenant account')
  }
}

function createdAfterLogin(user: User, authTime: number) {
  const created = user.metadata?.creationTime
  // Firebase records auth_time in whole seconds, including the first sign-in.
  return !!created && Math.floor(Date.parse(created) / 1000) > authTime
}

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
    // Firebase installs currentUser before returning the credential.
    const pending = tenantId ? tenantSignIns.get(auth) : undefined
    if (pending || !matchesSession(auth.currentUser)) {
      try {
        const signIn =
          pending ??
          signInForSSR(
            auth,
            nuxtApp.$firebaseAdminApp as AdminApp,
            decodedToken,
            tenantId
          )
        if (tenantId && !pending) tenantSignIns.set(auth, signIn)
        await signIn
        if (!matchesSession(auth.currentUser)) {
          throw new Error('Unexpected Firebase session')
        }
      } catch {
        logger.error('Server authentication failed')
        VueFireAuthServer(firebaseApp, nuxtApp.vueApp, null)
        return
      } finally {
        if (tenantId && !pending) tenantSignIns.delete(auth)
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
