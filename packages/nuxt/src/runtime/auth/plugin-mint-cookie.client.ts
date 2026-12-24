import {
  onIdTokenChanged,
  beforeAuthStateChanged,
  type User,
  type Auth,
} from 'firebase/auth'
import type { NuxtApp } from '#app'
import type { FirebaseApp } from 'firebase/app'
import { logger } from '../logging'

// Leave room for a cold start, but don't block the next request indefinitely.
const REQUEST_TIMEOUT = 30_000

const pendingRedirects = new WeakSet<FirebaseApp>()

// Firebase consumes this per-tab marker during initialization. Direct OAuth
// credentials and redirects otherwise give the middleware the same provider.
// This hint only selects the timing of the POST, never the user or tenant.
export function captureRedirect(app: FirebaseApp) {
  const { apiKey, authDomain } = app.options
  if (!authDomain) return
  try {
    if (
      sessionStorage.getItem(
        `firebase:pendingRedirect:${apiKey}:${app.name}`
      ) === '"true"'
    ) {
      pendingRedirects.add(app)
    }
  } catch {
    // Firebase cannot restore a browser redirect without session storage.
  }
}

export function setupMintCookie(nuxtApp: NuxtApp, endpoint: string) {
  const auth = nuxtApp.$firebaseAuth as Auth
  const restoringRedirect = pendingRedirects.delete(auth.app)
  const tenantId = nuxtApp.$config.public.vuefire?.auth?.tenantId
  // Nitro always mounts routes under the app base. ofetch would treat
  // /store/mint as already prefixed when the app base is /store/.
  const base = nuxtApp.$config.app.baseURL.replace(/\/$/, '')
  const sessionURL = base + endpoint
  let change = 0
  let previousUser: User | null | undefined
  let externalChange = 0
  let preparing = false
  let deferred: User | null | undefined
  let unconfirmed = 0
  const interrupted = new WeakSet<User>()
  let installing: { user: User | null; finish: () => void } | undefined
  let lastRequest: Promise<unknown> = Promise.resolve()
  // Wait for Firebase restoration before later Nuxt plugins can sign in.
  // A redirect can itself run middleware during that restoration.
  let redirectAttempted = false
  let redirect: { user: User | null; controller: AbortController } | undefined
  let failedRedirect: User | undefined
  let setupTimedOut = false
  let finishSetup!: (failed?: boolean) => void
  const ready = new Promise<void>((resolve, reject) => {
    // A verified redirect still needs both installation and a cookie write.
    // Only release a silent listener as a guest if no redirect is pending.
    const timer = setTimeout(() => {
      setupTimedOut = true
      redirect?.controller.abort()
      finishSetup(
        !!redirect ||
          (redirectAttempted && !!nuxtApp.payload.vuefireSessionHash)
      )
    }, REQUEST_TIMEOUT)
    finishSetup = (failed = false) => {
      clearTimeout(timer)
      if (failed && redirect) failedRedirect = redirect.user ?? undefined
      redirect = undefined
      if (failed) reject(new Error('Failed to establish the redirect session'))
      else resolve()
    }
  })

  beforeAuthStateChanged(
    auth,
    async (user) => {
      if (user && redirect) throw new Error('A redirect is still pending')
      const id = ++change
      preparing = true
      try {
        await mintCookie(user, true)
      } catch (error) {
        if (id === change && deferred === auth.currentUser) {
          void refresh(deferred)
        }
        throw error
      } finally {
        if (id === change) {
          deferred = undefined
          preparing = false
        }
      }
    },
    () => {
      // An abort can belong to an interrupted attempt. Once all outstanding
      // callbacks have settled, there is no newer installation to protect.
      if (settle() && installing) {
        installing.finish()
        void refresh(auth.currentUser)
      }
    }
  )

  onIdTokenChanged(auth, (user) => {
    if (user !== auth.currentUser) return
    // Storage events from another tab and signOut() as a guest bypass
    // beforeAuthStateChanged. Ignore the initial notification and token renewals.
    if (installing?.user === user) {
      settle()
      installing.finish()
    } else if (previousUser !== undefined && (!user || user !== previousUser)) {
      // Only a User object can identify a late installation. A null event
      // may equally be a sign-out from another tab.
      if (user && interrupted.delete(user)) settle()
      externalChange = ++change
      preparing = false
      deferred = undefined
      interruptInstallation()
    }
    const initial = previousUser === undefined
    previousUser = user
    if (initial) {
      // If Firebase falls back to a guest, clear only the session rendered
      // on this request. Another tab may have replaced it since then.
      const sessionHash = nuxtApp.payload.vuefireSessionHash
      const sessionToClear =
        !user && redirectAttempted && typeof sessionHash === 'string'
          ? sessionHash
          : undefined
      if (sessionToClear && !setupTimedOut)
        redirect = { user, controller: new AbortController() }
      if (redirect && user === redirect.user) {
        // A failed first write must stop startup. A background refresh can
        // tolerate failure because a session has already been established.
        return mintCookie(
          user,
          false,
          redirect.controller.signal,
          sessionToClear
        ).then(
          () => finishSetup(),
          () => finishSetup(true)
        )
      }
      finishSetup()
      if (!user && redirectAttempted) return
    }
    // The initial write owns the redirect, including token renewals it triggers.
    if (user && user === redirect?.user) return
    if (preparing) {
      deferred = user
      return
    }
    if (installing) return
    return refresh(user)
  })
  return ready

  // Firebase identifies neither the user nor the attempt in onAbort. Let
  // only one successful POST at a time await installation or rollback.
  function waitForInstallation(user: User | null) {
    unconfirmed++
    return new Promise<void>((resolve) => {
      // A persistence failure after middleware can leave both callbacks silent.
      const timer = setTimeout(() => {
        interruptInstallation()
        void refresh(auth.currentUser)
      }, REQUEST_TIMEOUT)
      installing = {
        user,
        finish() {
          clearTimeout(timer)
          installing = undefined
          resolve()
        },
      }
    })
  }

  function interruptInstallation() {
    if (installing?.user) interrupted.add(installing.user)
    installing?.finish()
  }

  function settle() {
    // A logout in another tab can report null before a local logout aborts.
    if (unconfirmed > 0) unconfirmed--
    return unconfirmed === 0
  }

  function refresh(user: User | null) {
    return mintCookie(user, false).catch(() => {
      logger.warn('Failed to refresh the session cookie')
    })
  }

  async function mintCookie(
    user: User | null,
    blocking: boolean,
    signal?: AbortSignal,
    sessionToClear?: string
  ) {
    const id = change
    // A late installation or renewal must not revive a failed redirect.
    if (!blocking && user === failedRedirect) return
    if (blocking && user && previousUser === undefined && !setupTimedOut) {
      redirectAttempted = restoringRedirect
    }
    // A restored user from another tenant cannot refresh the session. A
    // tokenless POST would sign out a newer session in another tab.
    if (user && (user.tenantId ?? undefined) !== tenantId) {
      if (blocking) throw new Error('Unexpected Auth tenant')
      return
    }
    let token: string | undefined
    if (blocking && user && previousUser === undefined && !auth.currentUser) {
      // Credential sign-ins can reach middleware before the first observer.
      // Redirects run inside initialization itself and cannot wait for it.
      const result = await user.getIdTokenResult(true)
      token = result.token
      if (
        !restoringRedirect ||
        result.signInProvider === 'custom' ||
        result.signInProvider === 'password' ||
        result.signInProvider === 'anonymous' ||
        result.signInProvider === 'phone'
      ) {
        await ready
      }
    } else {
      token = await user?.getIdToken(true)
    }
    if (blocking && id !== change)
      throw new Error('Superseded by a newer auth change')

    // POSTs must finish in order because the last response sets the cookie.
    const request = lastRequest.then(async () => {
      // A newer attempt can fail before it gets a token. Only an actual
      // user change can invalidate a refresh or a rollback.
      if (blocking && id !== change)
        throw new Error('Superseded by a newer auth change')
      if (!blocking && (user !== auth.currentUser || user === failedRedirect))
        return
      if (blocking && user) {
        if (previousUser === undefined && !auth.currentUser) {
          if (setupTimedOut) throw new Error('Auth restoration timed out')
          await post(true)
          if (setupTimedOut) throw new Error('Auth restoration timed out')
          if (id !== change)
            throw new Error('Superseded by a newer auth change')
          // Only a pending initial notification can commit a redirect.
          // If it already ran, finish the sign-in with a blocking write.
          if (previousUser === undefined) {
            redirect = { user, controller: new AbortController() }
            return
          }
        }
        // We cannot restore a foreign session if a later middleware rejects
        // this sign-in. Only explicit sign-out may clear the shared cookie.
        if (
          auth.currentUser &&
          (auth.currentUser.tenantId ?? undefined) !== tenantId
        ) {
          throw new Error('Sign out before changing Auth tenants')
        }
      }
      await post(false)
      // An external change can finish even during the POST.
      if (blocking && id < externalChange)
        throw new Error('Superseded by an external auth change')
      return blocking
    })
    lastRequest = request.then(
      (wroteBlockingCookie) => {
        if (wroteBlockingCookie) return waitForInstallation(user)
      },
      () => {}
    )
    await request

    async function post(verifyOnly: boolean) {
      // When the endpoint is outside the cookie path, the browser can only
      // compare the cookie on the SSR page before sending a regular logout.
      const path = nuxtApp.payload.vuefireSessionPath
      if (
        sessionToClear &&
        typeof path === 'string' &&
        sessionURL !== path &&
        !sessionURL.startsWith(path.endsWith('/') ? path : path + '/')
      ) {
        const check = await fetch(window.location.href, {
          method: 'HEAD',
          mode: 'same-origin',
          redirect: 'error',
          cache: 'no-store',
          headers: { 'x-vuefire-check-session': sessionToClear },
          signal,
        })
        const match = check.headers.get('x-vuefire-session-match')
        if (!check.ok || (match !== '0' && match !== '1')) {
          throw new Error('Could not check the rendered session')
        }
        if (match === '0' || auth.currentUser) return
        sessionToClear = undefined
      }
      const response = await $fetch.raw(sessionURL, {
        baseURL: '',
        method: 'POST',
        // The redirect write shares the startup deadline, even after a slow verification.
        ...(signal ? { signal } : { timeout: REQUEST_TIMEOUT }),
        headers: {
          'x-requested-with': 'XMLHttpRequest',
          ...(verifyOnly && { 'x-vuefire-verify-only': '1' }),
        },
        body: sessionToClear ? { sessionToClear } : { token },
      })
      // After a deployment an old tab can hit Nuxt's HTML fallback (200).
      if (response.status !== (user ? 201 : 204)) {
        throw new Error('Unexpected session endpoint response')
      }
    }
  }
}
