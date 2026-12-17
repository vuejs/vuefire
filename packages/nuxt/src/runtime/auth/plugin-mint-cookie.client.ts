import {
  onIdTokenChanged,
  beforeAuthStateChanged,
  type User,
  type Auth,
} from 'firebase/auth'
import { defineNuxtPlugin } from '#imports'
import { logger } from '../logging'

// Leave room for a cold start, but don't block the next request indefinitely.
const REQUEST_TIMEOUT = 30_000

export default defineNuxtPlugin((nuxtApp) => {
  const auth = nuxtApp.$firebaseAuth as Auth
  let change = 0
  let previousUser: User | null | undefined
  let externalChange = 0
  let preparing = false
  let ambiguousAbort = false
  let installing: { user: User | null; finish: () => void } | undefined
  let lastRequest: Promise<unknown> = Promise.resolve()

  beforeAuthStateChanged(
    auth,
    async (user) => {
      const id = ++change
      preparing = true
      try {
        await mintCookie(user, true)
      } finally {
        if (id === change) preparing = false
      }
    },
    () => {
      // After a timeout or an interruption, an abort may belong to an older
      // attempt. Leave reconciliation to the listener or the bounded wait.
      if (!ambiguousAbort) rollback()
    }
  )

  onIdTokenChanged(auth, (user) => {
    if (user !== auth.currentUser) return
    // Storage events from another tab and signOut() as a guest bypass
    // beforeAuthStateChanged. Ignore the initial notification and token renewals.
    if (installing?.user === user) {
      installing.finish()
    } else if (previousUser !== undefined && (!user || user !== previousUser)) {
      externalChange = ++change
      preparing = false
      if (installing) {
        ambiguousAbort = true
        installing.finish()
      }
    }
    previousUser = user
    if (preparing || installing) return
    return refresh(user)
  })

  // Firebase identifies neither the user nor the attempt in onAbort. Let
  // only one successful POST at a time await installation or rollback.
  function waitForInstallation(user: User | null) {
    return new Promise<void>((resolve) => {
      // A persistence failure after middleware can leave both callbacks silent.
      const timer = setTimeout(() => {
        ambiguousAbort = true
        rollback()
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

  function rollback() {
    if (!installing) return
    installing.finish()
    void refresh(auth.currentUser)
  }

  function refresh(user: User | null) {
    return mintCookie(user, false).catch(() => {
      logger.warn('Failed to refresh the session cookie')
    })
  }

  async function mintCookie(user: User | null, blocking: boolean) {
    const id = change
    const token = await user?.getIdToken(true)
    if (blocking && id !== change)
      throw new Error('Superseded by a newer auth change')
    // POSTs must finish in order because the last response sets the cookie.
    const request = lastRequest.then(async () => {
      // A newer attempt can fail before it gets a token. Only an actual
      // user change can invalidate a refresh or a rollback.
      if (blocking && id !== change)
        throw new Error('Superseded by a newer auth change')
      if (!blocking && user !== auth.currentUser) return
      await $fetch('/api/__session', {
        method: 'POST',
        timeout: REQUEST_TIMEOUT,
        headers: { 'x-requested-with': 'XMLHttpRequest' },
        body: { token },
      })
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
})
