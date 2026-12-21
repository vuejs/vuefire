import type { FirebaseApp } from 'firebase/app'
import { DatabaseReference, Query as DatabaseQuery } from 'firebase/database'
import { StorageReference } from 'firebase/storage'
import type { App } from 'vue-demi'
import { getDatabaseId } from '../firestore/databaseId'
import { getSSRScope } from './scope'
import {
  isClient,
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
  databases?: Record<string, Record<string, unknown>>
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
  const key = getSSRScope(firebaseApp, app)
  if (initialState) {
    // In the browser, keep the public default cache writable through f.
    if (isClient && initialState.databases?.['(default)']) {
      initialState.f = initialState.databases['(default)']
    }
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
  const target = getInitialValueTarget(dataSource, ssrKey, firebaseApp, app)
  return target?.initialState &&
    Object.prototype.hasOwnProperty.call(target.initialState, target.key)
    ? target.initialState[target.key]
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

  const [sourceType, path, databaseId] = getDataSourceInfo(dataSource)
  if (!sourceType) return

  const store = useSSRInitialState(undefined, firebaseApp, app)
  const key = ssrKey || path
  if (!key || isUnsafeKey(key)) return

  if (databaseId && databaseId.database !== '(default)') {
    if (!store.databases) {
      // Older clients read every Firestore source from f. Move the existing
      // object so pending default reads keep writing to the same store.
      store.databases = { '(default)': store.f }
      if (!isClient) store.f = {}
    }
    // Nuxt can give the installed app a request-specific name on the server.
    // Other apps in the same project can have different signed-in users.
    const { projectId, database, appName } = databaseId
    const scope = JSON.stringify([
      projectId,
      database,
      appName === firebaseApp.name ? null : appName,
    ])
    return {
      id: `named:${scope}:${key}`,
      key,
      initialState: (store.databases[scope] ??= {}),
    }
  }
  const initialState =
    sourceType === 'f' && !isClient && store.databases
      ? store.databases['(default)']
      : store[sourceType]
  return { id: `${sourceType}:${key}`, key, initialState }
}

function getDataSourceInfo(
  dataSource:
    | _FirestoreDataSource
    | DatabaseReference
    | DatabaseQuery
    | StorageReference
) {
  return isFirestoreDataReference(dataSource) || isFirestoreQuery(dataSource)
    ? (['f', dataSource.path, getDatabaseId(dataSource.firestore)] as const)
    : isDatabaseReference(dataSource)
      ? (['r', dataSource.toString()] as const)
      : isStorageReference(dataSource)
        ? (['s', dataSource.toString()] as const)
        : []
}
