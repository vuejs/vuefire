import { deleteApp, type FirebaseApp } from 'firebase/app'
import { LRUCache } from '@posva/lru-cache'
import { logger } from '../logging'

// Concurrent renders can outlive their cache entry.
const activeRequests = new WeakMap<FirebaseApp, number>()

function disposeApp(app: FirebaseApp) {
  if (activeRequests.has(app)) return
  logger.debug('Deleting Firebase app', app.name)
  void deleteApp(app)
}

// TODO: allow customizing
// TODO: find sensible defaults. Should they change depending on the platform?

// copied from https://github.com/FirebaseExtended/firebase-framework-tools/blob/e69f5bdd44695274ad88dbb4e21aac778ba60cc8/src/constants.ts
export const LRU_MAX_INSTANCES = 100
export const LRU_TTL = 1_000 * 60 * 5
export const appCache = new LRUCache<string, FirebaseApp>({
  max: LRU_MAX_INSTANCES,
  ttl: LRU_TTL,
  allowStale: true,
  // by default the cache deletes the app when getting it and it's stale
  // which creates errors about using a deleted app
  noDeleteOnStaleGet: true,
  updateAgeOnGet: true,
  updateAgeOnHas: true,
  dispose: disposeApp,
})

/** @internal */
export function retainApp(key: string, app: FirebaseApp) {
  activeRequests.set(app, (activeRequests.get(app) ?? 0) + 1)
  let released = false
  return () => {
    if (released) return
    released = true
    const remaining = activeRequests.get(app)! - 1
    if (remaining) {
      activeRequests.set(app, remaining)
      return
    }
    activeRequests.delete(app)
    // A new render may have cached the same default app or a new named app.
    if (appCache.peek(key) !== app) disposeApp(app)
  }
}
