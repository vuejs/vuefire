import {
  onIdTokenChanged,
  beforeAuthStateChanged,
  type User,
  type Auth,
} from 'firebase/auth'
import type { NuxtApp } from '#app'
import { logger } from '../logging'

// Leave room for a cold start, but don't block the next request indefinitely.
const REQUEST_TIMEOUT = 30_000

export function setupMintCookie(nuxtApp: NuxtApp, endpoint: string) {
  const auth = nuxtApp.$firebaseAuth as Auth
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

  beforeAuthStateChanged(
    auth,
    async (user) => {
      const id = ++change
      preparing = true
      try {
        await mintCookie(user, 'blocking')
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
        void refresh(auth.currentUser, 'rollback')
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
    previousUser = user
    if (preparing) {
      deferred = user
      return
    }
    if (installing) return
    return refresh(user)
  })

  // Firebase identifies neither the user nor the attempt in onAbort. Let
  // only one successful POST at a time await installation or rollback.
  function waitForInstallation(user: User | null) {
    unconfirmed++
    return new Promise<void>((resolve) => {
      // A persistence failure after middleware can leave both callbacks silent.
      const timer = setTimeout(() => {
        interruptInstallation()
        void refresh(auth.currentUser, 'rollback')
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

  function refresh(
    user: User | null,
    mode: 'refresh' | 'rollback' = 'refresh'
  ) {
    return mintCookie(user, mode).catch(() => {
      logger.warn('Failed to refresh the session cookie')
    })
  }

  async function mintCookie(
    user: User | null,
    mode: 'blocking' | 'refresh' | 'rollback'
  ) {
    const blocking = mode === 'blocking'
    // Firebase can restore a user from another deployment on this origin.
    const foreign = user && (user.tenantId ?? null) !== (auth.tenantId ?? null)
    if (foreign) {
      if (blocking) throw new Error('Unexpected Auth tenant')
      if (mode === 'refresh') return
    }
    // Roll back the cookie we just minted, keeping the original user for the stale check.
    const sessionUser = foreign ? null : user
    const id = change
    const token = await sessionUser?.getIdToken(true)
    if (blocking && id !== change)
      throw new Error('Superseded by a newer auth change')
    // POSTs must finish in order because the last response sets the cookie.
    const request = lastRequest.then(async () => {
      // A newer attempt can fail before it gets a token. Only an actual
      // user change can invalidate a refresh or a rollback.
      if (blocking && id !== change)
        throw new Error('Superseded by a newer auth change')
      if (!blocking && user !== auth.currentUser) return
      const response = await $fetch.raw(sessionURL, {
        baseURL: '',
        method: 'POST',
        timeout: REQUEST_TIMEOUT,
        headers: { 'x-requested-with': 'XMLHttpRequest' },
        body: { token },
      })
      // After a deployment an old tab can hit Nuxt's HTML fallback (200).
      if (response.status !== (sessionUser ? 201 : 204)) {
        throw new Error('Unexpected session endpoint response')
      }
      // An external change can finish even during the POST.
      if (blocking && id < externalChange)
        throw new Error('Superseded by an external auth change')
    })
    lastRequest = request.then(
      () => {
        if (blocking) return waitForInstallation(user)
      },
      () => {}
    )
    await request
  }
}
