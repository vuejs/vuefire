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

const boundCaches = new WeakSet<SSRStore>()

function bindDefaultCache(
  store: SSRStore,
  databases: NonNullable<SSRStore['databases']>
) {
  // A second view over the same state could be assigned back as its own cache.
  if (boundCaches.has(store)) return
  boundCaches.add(store)

  // Older clients use f for every database. Keep its wire representation
  // empty, even when a JSON replacer explicitly lists keys to include.
  if (!isClient) {
    Object.defineProperty(store, 'toJSON', {
      configurable: true,
      value: () => ({ ...store, f: {} }),
    })
  }

  // devalue enumerates the cache itself. Forward individual operations
  // without exposing the default entries a second time in the payload.
  const cache = () => databases['(default)']
  const view =
    !isClient &&
    new Proxy<SSRStore['f']>(
      {},
      {
        get: (_, key) => Reflect.get(cache(), key),
        set: (_, key, value) => Reflect.set(cache(), key, value),
        deleteProperty: (_, key) => Reflect.deleteProperty(cache(), key),
        has: (_, key) => Reflect.has(cache(), key),
        getOwnPropertyDescriptor(_, key) {
          const descriptor = Object.getOwnPropertyDescriptor(cache(), key)
          return descriptor && { ...descriptor, configurable: true }
        },
      }
    )
  Object.defineProperty(store, 'f', {
    enumerable: true,
    configurable: true,
    get: () => view || cache(),
    set(value: SSRStore['f']) {
      if (value !== view) databases['(default)'] = value
    },
  })
}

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
    if (initialState.databases?.['(default)']) {
      bindDefaultCache(initialState, initialState.databases)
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
      // Pending reads may already hold a reference to the default cache.
      store.databases = { '(default)': store.f }
      bindDefaultCache(store, store.databases)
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
  // A pending read must keep its original cache if the app replaces f.
  const initialState =
    sourceType === 'f' && store.databases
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
