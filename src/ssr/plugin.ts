import type { FirebaseApp } from 'firebase/app'
import { Query as DatabaseQuery } from 'firebase/database'
import {
  CollectionReference,
  DocumentReference,
  Query as FirestoreQuery,
} from 'firebase/firestore'
import { StorageReference } from 'firebase/storage'
import { useFirebaseApp, _FirebaseAppInjectionKey } from '../app'
import { noop } from '../shared'
import { deferInitialValueSetup } from './initialState'

export const appPendingPromises = new WeakMap<
  FirebaseApp,
  Map<string, { key: string; promise: Promise<unknown> }>
>()

export function clearPendingPromises(app: FirebaseApp) {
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
  app = useFirebaseApp()
) {
  if (!appPendingPromises.has(app)) {
    appPendingPromises.set(app, new Map())
  }
  const pendingPromises = appPendingPromises.get(app)!

  // TODO: skip this outside of SSR
  const registration = deferInitialValueSetup(
    dataSource,
    ssrKey,
    promise,
    app,
    (id) => pendingPromises.get(id)?.promise === promise
  )
  if (!registration) {
    // TODO: warn if in SSR context in other contexts than vite
    if (process.env.NODE_ENV !== 'production' /* && import.meta.env?.SSR */) {
      console.warn('[VueFire SSR]: Could not get the path of the data source')
    }
    return noop
  }

  const { id, key } = registration
  pendingPromises.set(id, { key, promise })
  return () => {
    if (pendingPromises.get(id)?.promise === promise) pendingPromises.delete(id)
  }
}

/**
 * Allows awaiting for all pending data sources. Useful to wait for SSR
 *
 * @param app - the firebase app
 * @returns - a Promise that resolves with an array of all the resolved pending promises
 */
export function usePendingPromises(app?: FirebaseApp) {
  app = app || useFirebaseApp()
  const pendingPromises = appPendingPromises.get(app)
  const p = pendingPromises
    ? Promise.all(
        Array.from(pendingPromises.values(), ({ key, promise }) =>
          promise.then((data) => [key, data] as const)
        )
      )
    : Promise.resolve([])

  // consume the promises
  appPendingPromises.delete(app)

  return p
}
