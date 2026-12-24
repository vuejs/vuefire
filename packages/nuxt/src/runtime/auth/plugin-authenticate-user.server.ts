import { hash } from 'node:crypto'
import { signInWithCustomToken, type Auth, type User } from 'firebase/auth'
import {
  type DecodedIdToken,
  getAuth as getAdminAuth,
} from 'firebase-admin/auth'
import type { FirebaseApp } from 'firebase/app'
import { getCookie, setResponseHeader, type H3Event } from 'h3'
import { markRaw } from 'vue'
import { AUTH_COOKIE_NAME, VueFireAuthServer } from 'vuefire/server'
import { sessionAdminApp } from '../admin/session'
import { DECODED_ID_TOKEN_SYMBOL, UserSymbol } from '../constants'
import { logger } from '../logging'
import { defineNuxtPlugin, useRequestEvent, useRuntimeConfig } from '#imports'

/**
 * Setups the auth state based on the cookie.
 */
export default defineNuxtPlugin(async (nuxtApp) => {
  const event = useRequestEvent()
  const firebaseApp = nuxtApp.$firebaseApp as FirebaseApp
  const auth = nuxtApp.$firebaseAuth as Auth
  const runtimeConfig = useRuntimeConfig()
  const tenantId = runtimeConfig.public.vuefire?.auth?.tenantId

  const decodedToken = nuxtApp[
    // we cannot use a symbol to index
    DECODED_ID_TOKEN_SYMBOL as unknown as string
  ] as DecodedIdToken | null | undefined

  const uid = decodedToken?.uid
  let user: User | null = null

  if (
    uid &&
    decodedToken.firebase?.tenant === tenantId &&
    (auth.tenantId ?? undefined) === tenantId
  ) {
    if (!matchesSession(auth.currentUser, uid, tenantId)) {
      try {
        // Issue the custom token in the same project that verified the cookie.
        const adminAuth = getAdminAuth(
          sessionAdminApp(
            runtimeConfig.public.vuefire?.config?.projectId,
            runtimeConfig.vuefire?.admin?.options
          )
        )
        const issuer =
          tenantId === undefined
            ? adminAuth
            : adminAuth.tenantManager().authForTenant(tenantId)
        const customToken = await issuer.createCustomToken(uid)
        await signInWithCustomToken(auth, customToken)
      } catch {
        logger.error('Server authentication failed')
        VueFireAuthServer(firebaseApp, nuxtApp.vueApp, null)
        return
      }
    }

    // Signing in is asynchronous and the SDK app can be shared by requests.
    if (matchesSession(auth.currentUser, uid, tenantId)) user = auth.currentUser
  }

  if (user) {
    // Custom-token sign-in loses the anonymous flag. Restore it from the
    // verified session without changing the SDK user cached for this UID.
    if (decodedToken?.firebase?.sign_in_provider === 'anonymous') {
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
      const cookie = getCookie(event as H3Event, AUTH_COOKIE_NAME)
      if (cookie) {
        // Identify this session without exposing the HttpOnly cookie.
        nuxtApp.payload.vuefireSessionHash = hash('sha256', cookie)
        const options = runtimeConfig.vuefire?.auth?.sessionCookie
        if (typeof options === 'object' && options?.path) {
          nuxtApp.payload.vuefireSessionPath = options.path
        }
      }
      // Prevent shared caches from storing authenticated SSR HTML
      setResponseHeader(event as H3Event, 'cache-control', 'private, no-store')
    }
  }

  VueFireAuthServer(firebaseApp, nuxtApp.vueApp, user)
})

function matchesSession(user: User | null, uid: string, tenantId?: string) {
  return user?.uid === uid && (user.tenantId ?? undefined) === tenantId
}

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
