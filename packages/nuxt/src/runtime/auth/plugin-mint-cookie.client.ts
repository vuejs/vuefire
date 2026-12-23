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

  beforeAuthStateChanged(
    auth,
    async (user) => {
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

  async function mintCookie(user: User | null, blocking: boolean) {
    const id = change
    // Firebase can restore a persisted user from a different tenant. Clear
    // the cookie in that case without forwarding the user's token or signing out.
    const mismatch = user && (user.tenantId ?? undefined) !== tenantId
    if (blocking && mismatch) throw new Error('Unexpected Auth tenant')
    const token = mismatch ? undefined : await user?.getIdToken(true)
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
      if (response.status !== (user && !mismatch ? 201 : 204)) {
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
