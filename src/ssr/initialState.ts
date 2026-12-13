import type { FirebaseApp } from 'firebase/app'
import { DatabaseReference, Query as DatabaseQuery } from 'firebase/database'
import { StorageReference } from 'firebase/storage'
import type { App } from 'vue-demi'
import { _getCurrentVueApp } from '../app'
import {
  isDatabaseReference,
  isFirestoreDataReference,
  isFirestoreQuery,
  isStorageReference,
  isUnsafeKey,
  _FirestoreDataSource,
  _Nullable,
} from '../shared'

export interface SSRStore {
  // firestore data
  f: Record<string, unknown>
  // rtdb data
  r: Record<string, unknown>

  // storage urls and metadata
  s: Record<string, string>

  // auth user
  u: Record<string, unknown>
}

// @internal
export const _initialStatesMap = new WeakMap<App | FirebaseApp, SSRStore>()

/**
 * Allows getting the initial state set during SSR on the client.
 *
 * @param initialState - the initial state to set for the app during SSR. Pass undefined to not set it
 * @param firebaseApp - the firebase app to get the initial state for
 * @param app - optional Vue app instance to isolate SSR state per request
 * @returns the initial states for the current app
 */
export function useSSRInitialState(
  initialState: SSRStore | undefined,
  firebaseApp: FirebaseApp,
  app?: App
): SSRStore {
  const key = _getCurrentVueApp(app) || firebaseApp
  if (initialState) {
    _initialStatesMap.set(key, initialState)
  } else if (!_initialStatesMap.has(key)) {
    _initialStatesMap.set(key, { f: {}, r: {}, s: {}, u: {} })
  }

  return _initialStatesMap.get(key)!
}

export function getInitialValue(
  dataSource: _Nullable<
    _FirestoreDataSource | DatabaseReference | DatabaseQuery | StorageReference
  >,
  ssrKey: string | undefined,
  fallbackValue: unknown,
  firebaseApp: FirebaseApp,
  app?: App
) {
  if (!dataSource) return fallbackValue

  const [sourceType, path] = getDataSourceInfo(dataSource)
  if (!sourceType) return fallbackValue

  const initialState: Record<string, unknown> =
    useSSRInitialState(undefined, firebaseApp, app)[sourceType] || {}
  const key = ssrKey || path

  // TODO: warn for queries on the client if there are other keys and this is during hydration

  // returns the fallback value if no key, otherwise initial state
  return key &&
    !isUnsafeKey(key) &&
    Object.prototype.hasOwnProperty.call(initialState, key)
    ? initialState[key]
    : fallbackValue
}

export function getInitialValueTarget(
  dataSource: _Nullable<
    _FirestoreDataSource | DatabaseReference | DatabaseQuery | StorageReference
  >,
  ssrKey: string | undefined | null,
  firebaseApp: FirebaseApp,
  app?: App
) {
  if (!dataSource) return

  const [sourceType, path] = getDataSourceInfo(dataSource)
  if (!sourceType) return

  const initialState: Record<string, unknown> = useSSRInitialState(
    undefined,
    firebaseApp,
    app
  )[sourceType]
  const key = ssrKey || path

  if (key && !isUnsafeKey(key)) {
    // Match the separate Firestore, RTDB and Storage hydration stores.
    const id = `${sourceType}:${key}`
    return { id, key, initialState }
  }
}

function getDataSourceInfo(
  dataSource:
    | _FirestoreDataSource
    | DatabaseReference
    | DatabaseQuery
    | StorageReference
) {
  return isFirestoreDataReference(dataSource) || isFirestoreQuery(dataSource)
    ? (['f', dataSource.path] as const)
    : isDatabaseReference(dataSource)
      ? (['r', dataSource.toString()] as const)
      : isStorageReference(dataSource)
        ? (['s', dataSource.toString()] as const)
        : []
}
