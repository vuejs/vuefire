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
}

export const appPendingPromises = new WeakMap<
  App | FirebaseApp,
  Map<string, PendingRead[]>
>()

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
): (reason?: 'denied') => void {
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

  const { id, key, initialState } = registration
  const reads = pendingPromises.get(id) || []
  const read: PendingRead = { key, promise }
  reads.push(read)
  pendingPromises.set(id, reads)

  // Keep earlier reads as fallbacks until the newest active read succeeds.
  function publishLatest() {
    const latest = reads[reads.length - 1]
    if (latest && 'value' in latest) {
      initialState[key] = latest.value
      reads.splice(0, reads.length - 1)
    }
  }

  promise
    .then((value) => {
      read.value = value
      if (reads[reads.length - 1] === read) publishLatest()
    })
    .catch(noop)

  return (reason) => {
    const index = reads.indexOf(read)
    if (index < 0) {
      // A newer read already replaced this one, but its finished result was
      // read before the denial too.
      // A list emptied earlier may since have been replaced for the same id.
      if (reason === 'denied' && pendingPromises.get(id) === reads) {
        for (let i = reads.length - 1; i >= 0; i--) {
          if ('value' in reads[i]!) reads.splice(i, 1)
        }
        if (!reads.length) pendingPromises.delete(id)
      }
      return
    }
    // Stopping a binding may restore the previous result. An access denial
    // invalidates that fallback, including older reads still in flight.
    if (reason === 'denied') reads.splice(0, index + 1)
    else reads.splice(index, 1)
    if (!reads.length) pendingPromises.delete(id)
    else if (!reason && index === reads.length) publishLatest()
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
