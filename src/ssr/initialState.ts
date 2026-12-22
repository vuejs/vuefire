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
export const _initialStatesMap = new WeakMap<
  App | FirebaseApp,
  { store: SSRStore; scope?: string }
>()

function databaseScope(
  projectId: string,
  database: string,
  appName: string | null
) {
  return JSON.stringify([projectId, database, appName])
}

function getDatabases(store: SSRStore) {
  store.databases ??= {}
  return store.databases
}

function bindFirestoreCache(store: SSRStore, scope = '(default)') {
  const databases = getDatabases(store)
  // Preserve pending writes to a flat cache. Never copy a live alias back
  // into the default database after a filter removed its data.
  databases['(default)'] ??=
    Object.getOwnPropertyDescriptor(store, 'f')?.value ?? {}
  databases[scope] ??= {}
  // Server filters see the app's selected database through state.f. Hide the
  // alias on the enclosing store so devalue only sends the scoped data.
  Object.defineProperty(store, 'f', {
    enumerable: isClient,
    configurable: true,
    get: () => (getDatabases(store)[scope] ??= {}),
    set(value: SSRStore['f']) {
      getDatabases(store)[scope] = value
    },
  })

  // JSON allowlists can explicitly include non-enumerable properties.
  if (!isClient) {
    Object.defineProperty(store, 'toJSON', {
      configurable: true,
      value: () => ({ ...store, f: {} }),
    })
  }
  return databases
}

function registerState(
  key: App | FirebaseApp,
  store: SSRStore = { f: {}, r: {}, s: {}, u: {} },
  scope?: string
) {
  if (scope || store.databases) bindFirestoreCache(store, scope)
  else store.f ??= {}
  _initialStatesMap.set(key, { store, scope })
  return store
}

// An earlier plugin may have already registered the store for this request.
export function configureFirestoreSSR(
  app: App,
  projectId: string,
  database: string
) {
  registerState(
    app,
    _initialStatesMap.get(app)?.store,
    databaseScope(projectId, database, null)
  )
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
  const current = _initialStatesMap.get(key)
  if (current && !initialState) {
    // A filter may have removed the entire map since the last binding.
    if (current.scope) getDatabases(current.store)
    return current.store
  }
  return registerState(key, initialState, current?.scope)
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
    const databases = store.databases ?? bindFirestoreCache(store)
    // Nuxt can give the installed app a request-specific name on the server.
    // Other apps in the same project can have different signed-in users.
    const { projectId, database, appName } = databaseId
    const scope = databaseScope(
      projectId,
      database,
      appName === firebaseApp.name ? null : appName
    )
    return {
      id: `named:${scope}:${key}`,
      key,
      initialState: (databases[scope] ??= {}),
    }
  }
  return {
    id: `${sourceType}:${key}`,
    key,
    initialState:
      sourceType === 'f' && store.databases
        ? (store.databases['(default)'] ??= {})
        : store[sourceType],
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
    ? (['f', dataSource.path, getDatabaseId(dataSource.firestore)] as const)
    : isDatabaseReference(dataSource)
      ? (['r', dataSource.toString()] as const)
      : isStorageReference(dataSource)
        ? (['s', dataSource.toString()] as const)
        : []
}
