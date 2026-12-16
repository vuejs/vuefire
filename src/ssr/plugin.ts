import type { FirebaseApp } from 'firebase/app'
import { Query as DatabaseQuery } from 'firebase/database'
import {
  CollectionReference,
  DocumentReference,
  Query as FirestoreQuery,
} from 'firebase/firestore'
import { StorageReference } from 'firebase/storage'
import type { App } from 'vue-demi'
import { useFirebaseApp } from '../app'
import { getSSRScope } from './scope'
import { noop } from '../shared'
import { getInitialValueTarget } from './initialState'

interface PendingRead {
  key: string
  promise: Promise<unknown>
  value?: unknown
  version?: number
}

export const appPendingPromises = new WeakMap<
  App | FirebaseApp,
  Map<string, PendingRead[]>
>()

const appDenialVersions = new WeakMap<App | FirebaseApp, Map<string, number>>()

export function clearPendingPromises(app: App | FirebaseApp) {
  appPendingPromises.delete(app)
}

export function addPendingPromise(
  promise: Promise<unknown>,
  dataSource:
    | DocumentReference<unknown>
    | FirestoreQuery<unknown>
    | CollectionReference<unknown>
    | DatabaseQuery
    | StorageReference,
  ssrKey?: string | null | undefined,
  app = useFirebaseApp(),
  vueApp?: App,
  isSSR = false
): (reason?: 'denied' | 'latest') => boolean | void {
  // Client callers can also consume registered reads with usePendingPromises().
  const registration = getInitialValueTarget(dataSource, ssrKey, app, vueApp)
  if (!registration) {
    if (process.env.NODE_ENV !== 'production' && isSSR) {
      console.warn(
        '[VueFire SSR]: Could not get the path of the data source. Pass a unique ssrKey for queries.'
      )
    }
    return noop
  }

  const scopeKey = getSSRScope(app, vueApp)
  if (!appPendingPromises.has(scopeKey)) {
    appPendingPromises.set(scopeKey, new Map())
  }
  const pendingPromises = appPendingPromises.get(scopeKey)!
  let denialVersions = appDenialVersions.get(scopeKey)
  if (!denialVersions) {
    denialVersions = new Map()
    appDenialVersions.set(scopeKey, denialVersions)
  }

  const { id, key, initialState } = registration
  const reads = pendingPromises.get(id) || []
  const read: PendingRead = { key, promise }
  reads.push(read)
  pendingPromises.set(id, reads)
  const currentDenialVersion = () => denialVersions.get(id) ?? 0

  // Keep earlier reads as fallbacks until the newest active read succeeds.
  function publishLatest() {
    const latest = reads[reads.length - 1]
    if (
      latest &&
      'value' in latest &&
      latest.version === currentDenialVersion()
    ) {
      initialState[key] = latest.value
      reads.splice(0, reads.length - 1)
    }
  }

  function dropStaleResults() {
    const version = currentDenialVersion()
    for (let i = reads.length - 1; i >= 0; i--) {
      if ('value' in reads[i]! && reads[i]!.version !== version) {
        reads.splice(i, 1)
      }
    }
  }

  promise
    .then((value) => {
      read.value = value
      read.version = currentDenialVersion()
      if (reads[reads.length - 1] === read) publishLatest()
    })
    .catch(noop)

  return (reason) => {
    const index = reads.indexOf(read)
    if (reason === 'latest') {
      if (index >= 0) {
        if (index < reads.length - 1) {
          reads.splice(index, 1)
          reads.push(read)
        }
        return true
      }
      // Re-attach if an earlier publish trimmed this read from the still-active list.
      const stillCurrent =
        pendingPromises.get(id) === reads &&
        (appPendingPromises.get(scopeKey) === pendingPromises ||
          (reads.length > 0 && !('value' in reads[reads.length - 1]!)))
      if (stillCurrent) {
        reads.push(read)
        return true
      }
      return false
    }
    // A newer read may have replaced this one, and a list emptied earlier may
    // since have been replaced for the same id.
    if (index < 0 && (reason !== 'denied' || pendingPromises.get(id) !== reads))
      return false
    // Stopping a binding may restore the previous result. An access denial
    // invalidates that fallback: older reads still in flight and every result
    // read before the denial, including in already-consumed collectors.
    if (reason === 'denied') {
      denialVersions.set(id, currentDenialVersion() + 1)
      reads.splice(0, index + 1)
      dropStaleResults()
    } else {
      reads.splice(index, 1)
      if (index === reads.length) {
        dropStaleResults()
        publishLatest()
      }
    }
    if (!reads.length) pendingPromises.delete(id)
    return true
  }
}

async function resolvePendingRead(reads: PendingRead[]) {
  // A once binding can stop while SSR is already waiting on its promise.
  let read: PendingRead
  let value: unknown
  do {
    read = reads[reads.length - 1]
    value = await read.promise
  } while (reads.length && reads[reads.length - 1] !== read)
  return [read.key, value] as const
}

/**
 * Allows awaiting for all pending data sources. Useful to wait for SSR
 *
 * @param app - the firebase app
 * @param vueApp - optional Vue app instance to isolate pending reads per request
 * @returns - a Promise that resolves with an array of all the resolved pending promises
 */
export function usePendingPromises(app?: FirebaseApp, vueApp?: App) {
  const scopeKey = getSSRScope(app, vueApp)
  const pendingPromises = appPendingPromises.get(scopeKey)
  const p = pendingPromises
    ? Promise.all(Array.from(pendingPromises.values(), resolvePendingRead))
    : Promise.resolve([])

  // consume the promises
  appPendingPromises.delete(scopeKey)

  return p
}
