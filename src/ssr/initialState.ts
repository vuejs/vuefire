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

  // storage urls, metadata and lists
  s: Record<string, unknown>

  // auth user
  u: Record<string, unknown>
}

type ServerFilter = (store: SSRStore) => void

// @internal
export const _initialStatesMap = new WeakMap<
  App | FirebaseApp,
  { store: SSRStore; filter?: ServerFilter }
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

// Before Nuxt selected a database, filters only knew about state.f. Show
// both defaults there, but keep the underlying caches separate for bindings.
// Nested edits affect only the object returned by the view. Redact nested
// fields in each relevant cache in state.databases.
function createFilterView(store: SSRStore, scope: string) {
  const selected = () => (getDatabases(store)[scope] ??= {})
  const primary = () => (getDatabases(store)['(default)'] ??= {})
  const isPrimaryOnly = (key: PropertyKey) =>
    !Object.prototype.hasOwnProperty.call(selected(), key) &&
    Object.prototype.hasOwnProperty.call(primary(), key)
  const owner = (key: PropertyKey) =>
    isPrimaryOnly(key) ? primary() : selected()

  const view = new Proxy<SSRStore['f']>(
    {},
    {
      get: (_, key) => Reflect.get(owner(key), key),
      has: (_, key) => Reflect.has(owner(key), key),
      ownKeys: () => [
        ...new Set([
          ...Reflect.ownKeys(primary()),
          ...Reflect.ownKeys(selected()),
        ]),
      ],
      getOwnPropertyDescriptor(_, key) {
        const descriptor = Reflect.getOwnPropertyDescriptor(owner(key), key)
        return descriptor && { ...descriptor, configurable: true }
      },
      set(_, key, value) {
        if (isPrimaryOnly(key)) return Reflect.set(primary(), key, value)
        return (
          Reflect.set(selected(), key, value) &&
          Reflect.deleteProperty(primary(), key)
        )
      },
      deleteProperty(_, key) {
        return (
          Reflect.deleteProperty(selected(), key) &&
          Reflect.deleteProperty(primary(), key)
        )
      },
    }
  )
  return {
    get: () => view,
    set(value: SSRStore['f']) {
      if (value === view) return
      // Replacing the flat view is an allowlist. Keep each visible key in
      // its original database and discard any shadowed or omitted values.
      const nextPrimary: SSRStore['f'] = Object.create(null)
      const nextSelected: SSRStore['f'] = Object.create(null)
      for (const [key, entry] of Object.entries(value)) {
        const target = isPrimaryOnly(key) ? nextPrimary : nextSelected
        target[key] = entry
      }
      const databases = getDatabases(store)
      databases['(default)'] = nextPrimary
      databases[scope] = nextSelected
    },
  }
}

function bindFirestoreCache(
  store: SSRStore,
  scope = '(default)',
  view?: PropertyDescriptor
) {
  const databases = getDatabases(store)
  // Preserve pending writes to a flat cache. Never copy a live alias back
  // into the default database after a filter removed its data.
  databases['(default)'] ??=
    Object.getOwnPropertyDescriptor(store, 'f')?.value ?? {}
  databases[scope] ??= {}
  // Keep the server-only view out of devalue and structuredClone.
  Object.defineProperty(store, 'f', {
    enumerable: isClient,
    configurable: true,
    ...(view ?? {
      get: () => (getDatabases(store)[scope] ??= {}),
      set(value: SSRStore['f']) {
        getDatabases(store)[scope] = value
      },
    }),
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
  filter?: ServerFilter
) {
  if (filter) filter(store)
  else if (store.databases) bindFirestoreCache(store)
  else store.f ??= {}
  _initialStatesMap.set(key, { store, filter })
  return store
}

// An earlier plugin may have already registered the store for this request.
export function configureFirestoreSSR(
  app: App,
  projectId: string,
  database: string
) {
  const scope = databaseScope(projectId, database, null)
  registerState(app, _initialStatesMap.get(app)?.store, (store) => {
    bindFirestoreCache(store, scope, createFilterView(store, scope))
  })
}

// Nuxt can install Auth before it supplies the server payload.
const initialPayloads = new WeakMap<
  App | FirebaseApp,
  'discard' | 'installed'
>()
export function discardInitialPayload(app: App) {
  if (!initialPayloads.has(app)) initialPayloads.set(app, 'discard')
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
  const scope = getSSRScope(firebaseApp, app)
  if (initialState && isClient) {
    const discard = initialPayloads.get(scope) === 'discard'
    initialPayloads.set(scope, 'installed')
    if (discard) return getState(scope)
  }
  return getState(scope, initialState)
}

function getState(key: App | FirebaseApp, initialState?: SSRStore) {
  const current = _initialStatesMap.get(key)
  if (
    current &&
    (!initialState || (current.filter && current.store === initialState))
  ) {
    // A filter may have removed the entire map since the last binding.
    if (current.filter) getDatabases(current.store)['(default)'] ??= {}
    return current.store
  }
  return registerState(key, initialState, current?.filter)
}

// Reads still running keep writing to the objects they started with.
export function clearInitialState(key: App | FirebaseApp) {
  const store = _initialStatesMap.get(key)?.store
  if (!store) return
  store.r = {}
  store.s = {}
  if (store.databases) store.databases = {}
  else store.f = {}
}

export function getInitialValue(
  dataSource: _Nullable<
    _FirestoreDataSource | DatabaseReference | DatabaseQuery | StorageReference
  >,
  ssrKey: string | undefined,
  fallbackValue: unknown,
  firebaseApp: FirebaseApp,
  scope?: App | FirebaseApp
) {
  const target = getInitialValueTarget(dataSource, ssrKey, firebaseApp, scope)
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
  scope?: App | FirebaseApp
) {
  if (!dataSource) return

  const [sourceType, path, databaseId] = getDataSourceInfo(dataSource)
  if (!sourceType) return

  const store = getState(scope ?? getSSRScope(firebaseApp))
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
