import type { FirebaseApp } from 'firebase/app'
import { Query as DatabaseQuery } from 'firebase/database'
import {
  CollectionReference,
  DocumentReference,
  Query as FirestoreQuery,
} from 'firebase/firestore'
import type { FullMetadata, StorageReference } from 'firebase/storage'
import type { App } from 'vue-demi'
import { useFirebaseApp } from '../app'
import { getSSRScope } from './scope'
import { isStorageReference, noop } from '../shared'
import type { StorageListState } from '../storage/list'
import {
  clearInitialState as clearCache,
  getInitialValueTarget,
} from './initialState'

interface KeyReadState {
  seq: number
  published: number
  deniedThrough: number
  denials: number
}

interface PendingRead {
  key: string
  source?: DataSource
  initialState: Record<string, unknown>
  storage: boolean
  promise: Promise<unknown>
  order: number
  state: KeyReadState
  value?: unknown
  latestMap?: object
  version?: number
}

export const appPendingPromises = new WeakMap<
  App | FirebaseApp,
  Map<string, PendingRead[]>
>()

const appKeyStates = new WeakMap<App | FirebaseApp, Map<string, KeyReadState>>()
// A failed Storage request may reuse the current cache, but cannot publish
// the binding's local value as a successful read.
const STORAGE_FALLBACK = Symbol()
const TAIL_MOVED = Symbol()
const listWaiters = new WeakMap<PendingRead[], Set<() => void>>()
const collecting = new WeakMap<App | FirebaseApp, Set<PendingRead[]>>()
const revoked = new WeakSet<PendingRead[]>()

function notifyTailMoved(reads: PendingRead[]) {
  const waiters = listWaiters.get(reads)
  if (waiters) {
    for (const notify of waiters) notify()
  }
}

function isInvalidated(read: PendingRead) {
  return (
    read.order <= read.state.deniedThrough ||
    ('value' in read && read.version !== read.state.denials)
  )
}

export function clearPendingPromises(app: App | FirebaseApp) {
  appPendingPromises.delete(app)
}

// A late callback must not evict a new account's read of the same key.
export function getReadStates(scope: App | FirebaseApp) {
  let states = appKeyStates.get(scope)
  if (!states) appKeyStates.set(scope, (states = new Map()))
  return states
}

export function clearInitialState(scope: App | FirebaseApp) {
  clearPendingPromises(scope)
  appKeyStates.delete(scope)
  for (const reads of collecting.get(scope) ?? []) {
    reads.length = 0
    notifyTailMoved(reads)
  }
  collecting.delete(scope)
  clearCache(scope)
}

// Live bindings register only their initial read. After a source switch,
// invalidate the denied key without touching the original registration.
export function denyLiveRead(
  id: string,
  app: FirebaseApp,
  scope = getSSRScope(app),
  sameAccount = true
) {
  const state = appKeyStates.get(scope)?.get(id)
  if (state) {
    state.denials++
    // A surviving listener can invalidate a collector, but a new account's
    // own pending read may still succeed and populate its cache afterwards.
    if (sameAccount) {
      state.deniedThrough = state.seq
      const pending = appPendingPromises.get(scope)
      pending?.get(id)?.splice(0)
      pending?.delete(id)
    }
    for (const reads of collecting.get(scope) ?? []) {
      if (reads[reads.length - 1]?.state === state) {
        revoked.add(reads)
        notifyTailMoved(reads)
      }
    }
  }
}

type DataSource =
  | DocumentReference<unknown>
  | FirestoreQuery<unknown>
  | CollectionReference<unknown>
  | DatabaseQuery
  | StorageReference
type RemovePendingRead = (reason?: 'denied' | 'latest') => boolean | void
type MatchesSSRSource = (other: DataSource) => boolean

/** @internal */
export interface FirestoreLiveRead {
  root?: 'received' | 'denied'
  update?: (map: object) => void
}

export function addPendingPromise(
  promise: Promise<unknown>,
  dataSource: DataSource,
  ssrKey?: string | null,
  app = useFirebaseApp(),
  scope?: App | FirebaseApp,
  matchesSSRSource?: MatchesSSRSource,
  liveMap?: FirestoreLiveRead
): RemovePendingRead {
  const { remove, record, read } = registerPendingRead(
    promise,
    dataSource,
    ssrKey,
    app,
    scope,
    matchesSSRSource
  )
  if (liveMap && read) {
    // Maps are replaced, unlike arrays. Update both the fallback read and
    // its cache entry, unless a newer binding already owns that entry.
    liveMap.update = (map) => {
      read.latestMap = map
      if (!('value' in read) || isInvalidated(read)) return
      if (read.initialState[read.key] === read.value) {
        read.initialState[read.key] = map
      }
      read.value = map
    }
    promise.then((value) => record(read.latestMap ?? value)).catch(noop)
  } else {
    promise.then(record).catch(noop)
  }
  return remove
}

// Storage controls settlement because a refresh can replace a running request.
// Publish synchronously before a caller awaiting the SDK result can refresh again.
export function createStorageRead(
  source: StorageReference,
  ssrKey: string | undefined,
  app: FirebaseApp,
  scope?: App | FirebaseApp,
  isContinuation = false
) {
  let resolve!: (value: unknown) => void
  const promise = new Promise<unknown>((r) => {
    resolve = r
  })
  const { remove, record } = registerPendingRead(
    promise,
    source,
    ssrKey,
    app,
    scope,
    undefined,
    isContinuation
  )
  return {
    remove,
    cancel() {
      resolve(null)
    },
    finish(value: string | FullMetadata | StorageListState | null) {
      const result = value ?? STORAGE_FALLBACK
      record(result)
      resolve(result)
    },
  }
}

function registerPendingRead(
  promise: Promise<unknown>,
  dataSource: DataSource,
  ssrKey: string | null | undefined,
  app: FirebaseApp,
  scopeKey = getSSRScope(app),
  matchesSSRSource?: MatchesSSRSource,
  isContinuation = false
) {
  // Client callers can also consume registered reads with usePendingPromises().
  const registration = getInitialValueTarget(dataSource, ssrKey, app, scopeKey)
  if (!registration) {
    if (process.env.NODE_ENV !== 'production' && matchesSSRSource) {
      console.warn(
        '[VueFire SSR]: Could not get the path of the data source. Pass a unique ssrKey for queries.'
      )
    }
    return { remove: noop, record: noop }
  }

  if (!appPendingPromises.has(scopeKey)) {
    appPendingPromises.set(scopeKey, new Map())
  }
  const pendingPromises = appPendingPromises.get(scopeKey)!
  const keyStates = getReadStates(scopeKey)

  const { id, key, initialState } = registration
  let state = keyStates.get(id)
  if (!state) {
    state = { seq: 0, published: 0, deniedThrough: 0, denials: 0 }
    keyStates.set(id, state)
  }
  const reads = pendingPromises.get(id) || []
  const read: PendingRead = {
    key,
    initialState,
    storage: isStorageReference(dataSource),
    promise,
    order: ++state.seq,
    state,
  }
  if (process.env.NODE_ENV !== 'production' && matchesSSRSource) {
    const previous = reads[reads.length - 1]?.source
    if (previous && !matchesSSRSource(previous)) {
      console.warn(
        '[VueFire SSR]: Bindings for different data sources share an SSR key and may hydrate with the same data. Pass a unique ssrKey to each source.'
      )
    }
    read.source = dataSource
  }
  // A later page is never cached, but its denial is ordered like any read.
  if (!isContinuation) {
    reads.push(read)
    pendingPromises.set(id, reads)
  }

  // Keep earlier reads as fallbacks until the newest active read succeeds.
  function publishLatest() {
    let index = reads.length - 1
    while (index >= 0 && reads[index]!.value === STORAGE_FALLBACK) index--
    const latest = reads[index]
    if (latest && 'value' in latest && !isInvalidated(latest)) {
      // A replacement in a consumed list can finish before a slower sibling
      // in another list. Both collectors share the same hydration entry.
      if (latest.storage) {
        if (latest.order < latest.state.published) return
        latest.state.published = latest.order
      }
      // The caller may have replaced the cache since this read started.
      latest.initialState[latest.key] = latest.value
      reads.splice(0, index)
    }
  }

  function dropStaleResults() {
    for (let i = reads.length - 1; i >= 0; i--) {
      if (isInvalidated(reads[i]!)) {
        reads.splice(i, 1)
      }
    }
  }

  const record = (value: unknown) => {
    read.value = value
    read.version = state.denials
    const last = reads[reads.length - 1]
    if (last !== read && last?.value !== STORAGE_FALLBACK) return
    if (
      value === STORAGE_FALLBACK &&
      !state.denials &&
      !(key in initialState)
    ) {
      // A missing file hydrates as null. Never recreate an evicted entry.
      initialState[key] = null
    }
    publishLatest()
  }

  const remove: RemovePendingRead = (reason) => {
    if (appKeyStates.get(scopeKey) !== keyStates) return false
    const index = reads.indexOf(read)
    if (reason === 'latest') {
      // A resolved sibling may have trimmed this read while the collector
      // still waits. Conversely a fallback can leave a finished list intact.
      if (
        pendingPromises.get(id) !== reads ||
        (appPendingPromises.get(scopeKey) !== pendingPromises &&
          !listWaiters.get(reads)?.size)
      )
        return false

      read.order = ++state.seq
      if (index !== reads.length - 1) {
        if (index >= 0) reads.splice(index, 1)
        reads.push(read)
        notifyTailMoved(reads)
      }
      return true
    }
    // Stopping a binding may restore the previous result. An access denial
    // invalidates that fallback: older reads still in flight and every result
    // read before the denial, including in already-consumed collectors.
    if (reason === 'denied') {
      // A Storage refresh can replace the entire list. Only a previous
      // denial for this key can discard a still-running Storage request.
      if (read.storage) {
        if (read.order <= state.deniedThrough) return false
      } else if (index < 0 && pendingPromises.get(id) !== reads) {
        return false
      }
      state.denials++
      state.deniedThrough = Math.max(state.deniedThrough, read.order)
      reads.splice(0, index + 1)
      dropStaleResults()
    } else {
      if (index < 0) return false
      reads.splice(index, 1)
      if (index === reads.length) {
        dropStaleResults()
        publishLatest()
      }
    }
    if (!reads.length && pendingPromises.get(id) === reads)
      pendingPromises.delete(id)
    return true
  }
  return { remove, record, read }
}

async function resolvePendingRead(
  reads: PendingRead[],
  scope: App | FirebaseApp
) {
  let active = collecting.get(scope)
  if (!active) collecting.set(scope, (active = new Set()))
  // A once binding can stop while SSR is already waiting on its promise.
  let read: PendingRead
  let value: unknown
  while (true) {
    read = reads[reads.length - 1]!
    let notify!: () => void
    const moved = new Promise<typeof TAIL_MOVED>((resolve) => {
      notify = () => resolve(TAIL_MOVED)
    })
    let waiters = listWaiters.get(reads)
    if (!waiters) {
      waiters = new Set()
      listWaiters.set(reads, waiters)
    }
    waiters.add(notify)
    active.add(reads)
    let result: unknown
    try {
      result = await Promise.race([read.promise, moved])
    } finally {
      waiters.delete(notify)
      active.delete(reads)
    }
    if (revoked.has(reads)) return { read, value: null, cancelled: true }
    if (result === TAIL_MOVED && reads.length) continue
    value = result === TAIL_MOVED ? null : result
    if (!reads.length || reads[reads.length - 1] === read) break
  }
  return { read, value }
}

/**
 * Consumes the current list of pending reads. A replacement Storage request
 * for the same binding, file and app stays with the call already waiting for it.
 *
 * @param app - the firebase app
 * @param vueApp - optional Vue app instance to isolate pending reads per request
 * @returns Pairs of keys and resolved values. Firestore keys are the supplied
 * `ssrKey` or the source path, followed by `//map` for `useCollectionMap()`.
 * When building a Map from the pairs, use a unique
 * `ssrKey` for each binding, including matching paths in different databases.
 */
export function usePendingPromises(app?: FirebaseApp, vueApp?: App) {
  const scopeKey = getSSRScope(app, vueApp)
  const states = appKeyStates.get(scopeKey)
  const pendingPromises = appPendingPromises.get(scopeKey)
  const p = pendingPromises
    ? Promise.all(
        Array.from(pendingPromises.values(), (reads) =>
          resolvePendingRead(reads, scopeKey)
        )
      ).then((results) =>
        results.map(({ read, value, cancelled }) => {
          // A sibling denial can arrive while another key is still pending.
          // Resolve fallbacks only when the whole collection is ready.
          if (
            cancelled ||
            states !== appKeyStates.get(scopeKey) ||
            isInvalidated(read)
          )
            value = null
          else if (read.latestMap) value = read.latestMap
          else if (
            read.storage &&
            (value === STORAGE_FALLBACK ||
              (value !== null && read.order < read.state.published))
          ) {
            value = read.initialState[read.key] ?? null
          }
          return [read.key, value] as const
        })
      )
    : Promise.resolve([])

  // consume the promises
  appPendingPromises.delete(scopeKey)

  return p
}
