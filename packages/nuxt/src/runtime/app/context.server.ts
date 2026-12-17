import { AsyncLocalStorage } from 'node:async_hooks'
import type { FirebaseApp } from 'firebase/app'
import type { NuxtApp } from 'nuxt/app'

interface Scope {
  current?: { vueApp: NuxtApp['vueApp']; firebaseApp: FirebaseApp }
}

// Nuxt can restore a previous app after an await even for unrelated callers.
// Only trust the async chain of the current plugin, hook or middleware.
const storage = new AsyncLocalStorage<Scope>()
const getAppContext = () => storage.getStore()?.current

export function installAppContext(
  nuxtApp: Pick<NuxtApp, 'vueApp' | 'runWithContext'>,
  firebaseApp: FirebaseApp
) {
  // A synchronous polyfill cannot isolate overlapping server requests.
  if ('__unenv__' in storage) return

  const run = nuxtApp.runWithContext.bind(nuxtApp)
  nuxtApp.runWithContext = (fn) => {
    const scope: Scope = { current: { vueApp: nuxtApp.vueApp, firebaseApp } }
    // Detached work (e.g. a timer) must not keep a completed request alive.
    const clear = () => {
      scope.current = undefined
    }
    try {
      const result = storage.run(scope, () => run(fn))
      if (result instanceof Promise) return result.finally(clear)
      clear()
      return result
    } catch (error) {
      clear()
      throw error
    }
  }
  return getAppContext
}
