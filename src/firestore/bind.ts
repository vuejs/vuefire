import { extractRefs, firestoreDefaultConverter, sameDocument } from './utils'
import { denySource, hasDeniedReference, pendingConfirmation } from './denied'
import {
  walkGet,
  callOnceWithArg,
  OperationsType,
  ResetOption,
  _DataSourceOptions,
  noop,
  _ResolveRejectFn,
  toValue,
} from '../shared'
import { ref, Ref } from 'vue-demi'
import type {
  CollectionReference,
  DocumentChange,
  DocumentReference,
  DocumentSnapshot,
  FirestoreDataConverter,
  FirestoreError,
  Query,
  QuerySnapshot,
  SnapshotListenOptions,
  SnapshotOptions,
} from 'firebase/firestore'
import {
  getDoc,
  getDocs,
  getDocFromServer,
  getDocsFromServer,
  onSnapshot,
} from 'firebase/firestore'

/**
 * Options when binding a Firestore document or collection.
 */
export interface FirestoreRefOptions<TData = unknown>
  extends _DataSourceOptions<TData> {
  /**
   * The maximum depth to bind nested refs. A nested ref that isn't bound will stay as the ref path while a bound ref
   * will contain the same data as if the ref was bound directly.
   */
  maxRefDepth?: number

  /**
   * @inheritDoc {SnapshotOptions}
   */
  snapshotOptions?: SnapshotOptions

  /**
   * @inheritDoc {SnapshotListenOptions}
   */
  snapshotListenOptions?: SnapshotListenOptions

  /**
   * Default Firestore converter to use with snapshots.
   */
  converter?: FirestoreDataConverter<unknown>
}

/**
 * Type of the global options for firestore refs. Some values cannot be `undefined`.
 * @internal
 */
export interface _FirestoreRefOptionsWithDefaults extends FirestoreRefOptions {
  isSSR?: boolean

  /**
   * @defaultValue `false`
   */
  reset: ResetOption
  /**
   * @defaultValue `true`
   */
  wait: boolean

  /**
   * @defaultValue `2`
   */
  maxRefDepth: number

  /**
   * Default Firestore converter to use with snapshots. Make sure to reuse the original serializer to add the object id.
   * See https://vuefire.vuejs.org/guide/global-options.html
   */
  converter: FirestoreDataConverter<unknown>

  /**
   * @defaultValue `{ serverTimestamps: 'estimate' }` to avoid `null` values
   */
  snapshotOptions: SnapshotOptions
}

/**
 * Global default options
 */
const DEFAULT_OPTIONS: _FirestoreRefOptionsWithDefaults = {
  reset: false,
  wait: true,
  maxRefDepth: 2,
  converter: firestoreDefaultConverter,
  snapshotOptions: { serverTimestamps: 'estimate' },
}
export { DEFAULT_OPTIONS as firestoreOptionsDefaults }

interface FirestoreSubscription {
  unsub: () => void
  ref: DocumentReference
  data: () => unknown
  resolved: boolean
}

// Kept across parent snapshots so existing listeners share the same count.
interface DocumentSubscriptions {
  byKey: Record<string, FirestoreSubscription>
  pending: number
  stopped?: boolean
  publishing?: unknown
}

function createSubscriptions(): DocumentSubscriptions {
  return { byKey: Object.create(null), pending: 0 }
}

/**
 * A row of a bound collection with its current index in the array. The index is
 * kept up to date so the indexed paths of its nested refs follow the row.
 * @internal
 */
interface _CollectionRow {
  subs: DocumentSubscriptions
  index: number
}

function unsubscribe(subs: DocumentSubscriptions, key: string) {
  const entry = subs.byKey[key]
  if (!entry.resolved) subs.pending--
  entry.unsub()
  delete subs.byKey[key]
}

function unsubscribeAll(subs: DocumentSubscriptions) {
  for (const key in subs.byKey) unsubscribe(subs, key)
}

/**
 * A path within the target object. Indexed paths of collection rows shift
 * whenever a sibling is added, removed or moved, so they are passed around as a
 * getter and read right before each write instead of being frozen when the
 * subscription is created.
 * @internal
 */
type _PathSource = string | (() => string)

function resolvePath(path: _PathSource): string {
  return typeof path === 'function' ? path() : path
}

/**
 * Checks if a read failed because the user is not allowed to access the data.
 * @internal
 */
export function isAccessDenied(error: unknown) {
  return (
    error != null &&
    typeof error === 'object' &&
    'code' in error &&
    (error.code === 'permission-denied' || error.code === 'unauthenticated')
  )
}

function updateDataFromDocumentSnapshot<T>(
  options: _FirestoreRefOptionsWithDefaults,
  target: Ref<T>,
  path: _PathSource,
  snapshot: DocumentSnapshot<T>,
  subs: DocumentSubscriptions,
  ops: OperationsType,
  depth: number,
  resolve: _ResolveRejectFn,
  reject: _ResolveRejectFn
) {
  const currentPath = resolvePath(path)
  const [data, refs] = extractRefs(
    snapshot.data(options.snapshotOptions),
    subs.byKey,
    options
  )
  // A synchronous watcher can replace the target in the middle of this write.
  const refKeys = Object.keys(refs)
  if (!depth && (!refKeys.length || !options.maxRefDepth))
    subs.publishing = data
  ops.set(target, currentPath, data)
  subs.publishing = undefined
  if (subs.stopped) return
  subscribeToRefs(
    options,
    target,
    path,
    subs,
    refs,
    ops,
    depth,
    resolve,
    reject,
    refKeys
  )
}

interface SubscribeToDocumentParameter {
  target: Ref<unknown>
  path: _PathSource
  depth: number
  resolve: () => void
  reject: _ResolveRejectFn
  ops: OperationsType
  ref: DocumentReference
}

function listenToDocument<T>(
  source: DocumentReference<T>,
  options: _FirestoreRefOptionsWithDefaults,
  next: (snapshot: DocumentSnapshot<T>) => void,
  reject: _ResolveRejectFn,
  prepare?: (denied: boolean) => void,
  usePathFallback?: () => void
) {
  let confirm = !options.isSSR && pendingConfirmation(source)
  prepare?.(!!confirm)
  function onError(error: unknown) {
    if (!options.isSSR && isAccessDenied(error)) denySource(source)
    reject(error)
    // A server-only read cannot deliver a cached snapshot while offline.
    if (
      confirm &&
      options.once &&
      (error as FirestoreError)?.code === 'unavailable'
    ) {
      usePathFallback?.()
    }
  }
  function onData(snapshot: DocumentSnapshot<T>) {
    if (confirm) {
      if (snapshot.metadata.fromCache) {
        // A readable parent can publish its path fallback while offline.
        usePathFallback?.()
        return
      }
      confirm()
      confirm = undefined
    }
    next(snapshot)
  }
  if (options.once) {
    return subscribeOnce(
      confirm ? getDocFromServer(source) : getDoc(source),
      onData,
      onError
    )
  }
  // If the contents are unchanged, only metadata signals server confirmation.
  return confirm
    ? onSnapshot(source, { includeMetadataChanges: true }, onData, onError)
    : onSnapshot(source, next, onError)
}

function subscribeToDocument(
  {
    ref,
    target,
    path,
    depth,
    resolve,
    reject,
    ops,
  }: SubscribeToDocumentParameter,
  options: _FirestoreRefOptionsWithDefaults
) {
  const subs = createSubscriptions()
  function onData(snapshot: DocumentSnapshot) {
    if (subs.stopped) return
    try {
      if (snapshot.exists()) {
        updateDataFromDocumentSnapshot(
          options,
          target,
          path,
          snapshot,
          subs,
          ops,
          depth,
          resolve,
          reject
        )
      } else {
        unsubscribeAll(subs)
        ops.set(target, resolvePath(path), null)
        resolve()
      }
    } catch (error) {
      reject(error)
    }
  }

  function onError(error: unknown) {
    if (subs.stopped) return
    if (isAccessDenied(error)) {
      unsubscribeAll(subs)
      reject(error)
      // like a ref that isn't bound, the parent document is still readable
      ops.set(target, resolvePath(path), ref.path)
      // Keep the rejected promise, but release this slot so a waiting
      // collection can publish the readable rows with the path fallback.
      if (!subs.stopped) resolve()
      return
    }
    reject(error)
  }

  const unbind = listenToDocument(
    ref,
    options,
    onData,
    onError,
    undefined,
    resolve
  )

  return () => {
    subs.stopped = true
    unbind()
    unsubscribeAll(subs)
  }
}

// The SDK cannot cancel getDoc/getDocs. A stopped binding must ignore both outcomes.
function subscribeOnce<T>(
  read: Promise<T>,
  onData: (snapshot: T) => void,
  reject: _ResolveRejectFn
) {
  let active = true
  void read
    .then((snapshot) => {
      if (active) onData(snapshot)
    })
    .catch((error) => {
      if (active) reject(error)
    })
  return () => {
    active = false
  }
}

function subscribeToRefs(
  options: _FirestoreRefOptionsWithDefaults,
  target: Ref<unknown>,
  path: _PathSource,
  subs: DocumentSubscriptions,
  refs: Record<string, DocumentReference>,
  ops: OperationsType,
  depth: number,
  resolve: _ResolveRejectFn,
  reject: _ResolveRejectFn,
  refKeys = Object.keys(refs)
) {
  for (const key in subs.byKey) {
    if (!Object.prototype.hasOwnProperty.call(refs, key)) unsubscribe(subs, key)
  }

  if (!refKeys.length || ++depth > options.maxRefDepth)
    return resolve(resolvePath(path))

  function resolveIfReady() {
    if (subs.pending === 0) resolve(resolvePath(path))
  }

  refKeys.forEach((refKey) => {
    const sub = subs.byKey[refKey]
    const ref = refs[refKey]
    // read lazily: the row this ref belongs to can be shifted by a sibling
    // while the document is still pending
    const docPath = () => `${resolvePath(path)}.${refKey}`

    // unsubscribe if bound to a different ref
    if (sub) {
      if (sameDocument(sub.ref, ref)) return
      unsubscribe(subs, refKey)
    }

    let cachedData: unknown
    subs.pending++
    const entry: FirestoreSubscription = (subs.byKey[refKey] = {
      data: () => cachedData ?? walkGet(target, docPath()),
      ref,
      resolved: false,
      unsub: noop,
    })
    const entryOps: OperationsType = {
      ...ops,
      set(target, key, value) {
        const currentDocPath = docPath()
        if (key === currentDocPath) {
          cachedData = value
        } else if (
          cachedData != null &&
          typeof cachedData === 'object' &&
          typeof walkGet(target, currentDocPath) === 'string'
        ) {
          ops.set(target, currentDocPath, cachedData)
        }
        return ops.set(target, key, value)
      },
    }

    entry.unsub = subscribeToDocument(
      {
        ref,
        target,
        path: docPath,
        depth,
        ops: entryOps,
        resolve: () => {
          if (entry.resolved) return
          entry.resolved = true
          subs.pending--
          resolveIfReady()
        },
        reject,
      },
      options
    )
  })

  resolveIfReady()
}

// TODO: Remove ops and use just a getter function to be able to retrieve the current target ref and make things work with wait as well

export function bindCollection<T = unknown>(
  target: Ref<unknown[]>,
  collection: CollectionReference<T> | Query<T>,
  ops: OperationsType,
  resolve: _ResolveRejectFn,
  reject: _ResolveRejectFn,
  extraOptions?: FirestoreRefOptions
) {
  const options = Object.assign({}, DEFAULT_OPTIONS, extraOptions) // fill default values

  const { snapshotListenOptions, snapshotOptions, wait, once } = options

  const key = 'value'
  // with wait we delay changes to the target until all values are resolved
  let arrayRef = wait ? ref<unknown[]>([]) : target
  let confirm = !options.isSSR && pendingConfirmation(collection)
  // Clear once: a synchronous watcher can install a new binding on this write.
  if (
    !wait ||
    confirm ||
    (!options.isSSR && hasDeniedReference(target.value))
  ) {
    ops.set(target, key, [])
  }
  let pendingRows: Set<_CollectionRow> | undefined = new Set()
  let processingChanges = false
  let stopOnSnapshot = noop
  let stopped = false
  let publishing: unknown[] | undefined

  function publishInitialSnapshotIfReady() {
    if (processingChanges || !pendingRows || pendingRows.size) return

    pendingRows = undefined
    if (wait) {
      publishing = toValue(arrayRef)
      ops.set(target, key, publishing)
      publishing = undefined
      if (stopped) return
      arrayRef = target
    }
    resolve(toValue(arrayRef))
  }

  function resolveRow(row: _CollectionRow) {
    if (pendingRows?.delete(row)) publishInitialSnapshotIfReady()
  }

  function rejectNested(error: unknown) {
    // Other rows may still be loading. Drop any hydrated snapshot immediately,
    // after discarding earlier SSR reads so a synchronous stop cannot restore them.
    const clearHydrated = Boolean(wait && pendingRows && isAccessDenied(error))
    reject(error)
    if (clearHydrated) ops.set(target, key, [])
  }

  // contain ref subscriptions of objects
  // arraySubs is a mirror of array: each row keeps its own index so the nested
  // refs it is waiting on always write back into it, even when a sibling is
  // added, removed or moved while they are still pending
  const arraySubs: _CollectionRow[] = []

  function reindexFrom(start: number) {
    for (let i = start; i < arraySubs.length; i++) {
      arraySubs[i].index = i
    }
  }

  function rowPath(row: _CollectionRow): () => string {
    return () => `${key}.${row.index}`
  }

  const change = {
    added: ({ newIndex, doc }: Pick<DocumentChange<T>, 'newIndex' | 'doc'>) => {
      const row: _CollectionRow = {
        subs: createSubscriptions(),
        index: newIndex,
      }
      pendingRows?.add(row)
      arraySubs.splice(newIndex, 0, row)
      reindexFrom(newIndex)
      const subs = row.subs
      const [data, refs] = extractRefs(
        doc.data(snapshotOptions),
        subs.byKey,
        options
      )
      ops.add(toValue(arrayRef), newIndex, data)
      if (stopped) return
      subscribeToRefs(
        options,
        arrayRef,
        rowPath(row),
        subs,
        refs,
        ops,
        0,
        () => resolveRow(row),
        rejectNested
      )
    },
    modified: ({ oldIndex, newIndex, doc }: DocumentChange<T>) => {
      const array = toValue(arrayRef)
      const row = arraySubs[oldIndex]
      pendingRows?.add(row)
      const subs = row.subs
      const [data, refs] = extractRefs(
        doc.data(snapshotOptions),
        subs.byKey,
        options
      )
      if (oldIndex !== newIndex) {
        arraySubs.splice(oldIndex, 1)
        arraySubs.splice(newIndex, 0, row)
        reindexFrom(Math.min(oldIndex, newIndex))
      }
      ops.remove(array, oldIndex)
      if (stopped) return
      ops.add(array, newIndex, data)
      if (stopped) return
      subscribeToRefs(
        options,
        arrayRef,
        rowPath(row),
        subs,
        refs,
        ops,
        0,
        () => resolveRow(row),
        rejectNested
      )
    },
    removed: ({ oldIndex }: DocumentChange<T>) => {
      const array = toValue(arrayRef)
      ops.remove(array, oldIndex)
      const [row] = arraySubs.splice(oldIndex, 1)
      unsubscribeAll(row.subs)
      reindexFrom(oldIndex)
      resolveRow(row)
    },
  }

  // callback to get all the data at once and know when it's ready
  function onSnapshotCallback(snapshot: QuerySnapshot<T>) {
    if (confirm && snapshot.metadata.fromCache) return

    // A snapshot can remove a pending row and add its replacement in the same batch.
    processingChanges = true
    try {
      if (confirm) {
        confirm()
        confirm = undefined
        // Changes are relative to the ignored cached snapshot, possibly empty.
        snapshot.docs.forEach((doc, newIndex) => {
          if (!stopped) change.added({ doc, newIndex })
        })
      } else {
        snapshot.docChanges(snapshotListenOptions).forEach((c) => {
          if (!stopped) change[c.type](c)
        })
      }
    } finally {
      processingChanges = false
    }
    publishInitialSnapshotIfReady()
  }

  function onError(error: unknown) {
    if (isAccessDenied(error)) {
      if (!options.isSSR) denySource(collection)
      arraySubs.forEach((row) => unsubscribeAll(row.subs))
      pendingRows = undefined
      reject(error)
      ops.set(target, key, [])
      return
    }
    reject(error)
  }

  if (once) {
    stopOnSnapshot = subscribeOnce(
      confirm ? getDocsFromServer(collection) : getDocs(collection),
      onSnapshotCallback,
      onError
    )
  } else {
    // we need a way to detect when the data is fully loaded
    stopOnSnapshot = confirm
      ? onSnapshot(
          collection,
          { includeMetadataChanges: true },
          onSnapshotCallback,
          onError
        )
      : onSnapshot(collection, onSnapshotCallback, onError)
  }

  return (reset?: FirestoreRefOptions['reset']) => {
    stopped = true
    if (publishing && !once && !reset) resolve(publishing)
    stopOnSnapshot()
    pendingRows = undefined
    if (reset) {
      const value = typeof reset === 'function' ? reset() : []
      ops.set(target, key, value)
    }
    arraySubs.forEach((row) => unsubscribeAll(row.subs))
  }
}

/**
 * Binds a Document to a property of vm
 * @param param0
 * @param extraOptions
 */
export function bindDocument<T>(
  target: Ref<unknown>,
  document: DocumentReference<T>,
  ops: OperationsType,
  resolve: _ResolveRejectFn,
  reject: _ResolveRejectFn,
  extraOptions?: FirestoreRefOptions
) {
  const options = Object.assign({}, DEFAULT_OPTIONS, extraOptions) // fill default values
  const key = 'value'

  const subs = createSubscriptions()
  // bind here the function so it can be resolved anywhere
  // this is specially useful for refs
  resolve = callOnceWithArg(
    resolve,
    () => subs.publishing ?? walkGet(target, key)
  )
  let stopOnSnapshot = noop

  function onSnapshotCallback(snapshot: DocumentSnapshot<T>) {
    if (snapshot.exists()) {
      updateDataFromDocumentSnapshot(
        options,
        target,
        key,
        snapshot,
        subs,
        ops,
        0,
        resolve,
        reject
      )
    } else {
      unsubscribeAll(subs)
      ops.set(target, key, null)
      resolve(null)
    }
  }

  function onError(error: unknown) {
    if (isAccessDenied(error)) {
      unsubscribeAll(subs)
      reject(error)
      ops.set(target, key, null)
      return
    }
    reject(error)
  }

  stopOnSnapshot = listenToDocument(
    document,
    options,
    onSnapshotCallback,
    onError,
    (denied) => {
      if (denied || (!options.isSSR && hasDeniedReference(target.value))) {
        ops.set(target, key, null)
      }
    }
  )

  return (reset?: FirestoreRefOptions['reset']) => {
    subs.stopped = true
    if (subs.publishing !== undefined && !options.once && !reset) {
      resolve(subs.publishing)
    }
    stopOnSnapshot()
    if (reset) {
      const value = typeof reset === 'function' ? reset() : null
      ops.set(target, key, value)
    }
    unsubscribeAll(subs)
  }
}
