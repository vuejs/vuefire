import { extractRefs, firestoreDefaultConverter } from './utils'
import { denySource, pendingConfirmation } from './denied'
import type { LiveMapRead } from '../ssr/plugin'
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
 * Builds the object `useCollectionMap()` publishes instead of the array of rows.
 * @internal
 */
export type _ToDocumentMap = (
  rows: ReadonlyArray<{ id: string }>,
  data: ReadonlyArray<unknown>
) => object

/**
 * Type of the global options for firestore refs. Some values cannot be `undefined`.
 * @internal
 */
export interface _FirestoreRefOptionsWithDefaults extends FirestoreRefOptions {
  isSSR?: boolean

  /**
   * Set by `useCollectionMap()`.
   */
  toMap?: _ToDocumentMap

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
  // Firestore unique key eg: items/12
  path: string
  data: () => unknown
  resolved: boolean
}

// Kept across parent snapshots so existing listeners share the same count.
interface DocumentSubscriptions {
  byKey: Record<string, FirestoreSubscription>
  pending: number
  active: boolean
}

function createSubscriptions(): DocumentSubscriptions {
  return { byKey: Object.create(null), pending: 0, active: true }
}

/**
 * A row of a bound collection with its current index in the array. The index is
 * kept up to date so the indexed paths of its nested refs follow the row.
 * @internal
 */
interface _CollectionRow {
  id: string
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

function stopSubscriptions(subs: DocumentSubscriptions) {
  subs.active = false
  unsubscribeAll(subs)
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
  // the converter can stop the binding
  if (!subs.active) return
  ops.set(target, currentPath, data)
  subscribeToRefs(
    options,
    target,
    path,
    subs,
    refs,
    ops,
    depth,
    resolve,
    reject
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
    if (!subs.active) return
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
    if (!subs.active) return
    if (isAccessDenied(error)) {
      unsubscribeAll(subs)
      reject(error)
      // like a ref that isn't bound, the parent document is still readable
      ops.set(target, resolvePath(path), ref.path)
      // Keep the rejected promise, but release this slot so a waiting
      // collection can publish the readable rows with the path fallback.
      if (subs.active) resolve()
      return
    }
    reject(error)
  }

  const unbind = options.once
    ? subscribeOnce(getDoc(ref), onData, onError)
    : onSnapshot(ref, onData, onError)

  return () => {
    unbind()
    stopSubscriptions(subs)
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
  reject: _ResolveRejectFn
) {
  // writing the data can trigger a watcher that stops the binding
  if (!subs.active) return
  const refKeys = Object.keys(refs)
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
      if (sub.path === ref.path) return
      unsubscribe(subs, refKey)
    }

    let cachedData: unknown
    subs.pending++
    const entry: FirestoreSubscription = (subs.byKey[refKey] = {
      data: () => cachedData ?? walkGet(target, docPath()),
      path: ref.path,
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
          if (!subs.active) return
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
  extraOptions?: FirestoreRefOptions &
    Pick<_FirestoreRefOptionsWithDefaults, 'toMap'>,
  liveMap?: LiveMapRead
) {
  const options = Object.assign({}, DEFAULT_OPTIONS, extraOptions) // fill default values

  const { snapshotListenOptions, snapshotOptions, wait, once, toMap } = options
  const emptyValue = () => (toMap ? toMap([], []) : [])
  let confirm = !options.isSSR && pendingConfirmation(collection)

  const key = 'value'
  // with wait we delay changes to the target until all values are resolved
  // a map is a copy, so its rows always stay in an array of their own
  let arrayRef = wait || toMap ? ref<unknown[]>([]) : target
  if (!wait) ops.set(target, key, emptyValue())
  let pendingRows: Set<_CollectionRow> | undefined = new Set()
  let processingChanges = false
  let active = true
  let stopOnSnapshot = noop

  // The map shares its rows with the array, so only added, moved, replaced and
  // removed documents require a new one
  function publishMap() {
    const map = toMap!(arraySubs, toValue(arrayRef))
    // Only later snapshots should override the initial promise for collectors.
    const initial = !!pendingRows
    if (!initial) liveMap?.update?.(map)
    ops.set(target, key, map)
    // A synchronous watcher stopped the binding before the initial resolve.
    if (!wait && initial && !pendingRows) resolve(toValue(target))
  }

  function publishInitialSnapshotIfReady() {
    if (processingChanges || !pendingRows || pendingRows.size) return

    if (wait) {
      if (toMap) {
        publishMap()
      } else {
        ops.set(target, key, toValue(arrayRef))
        arrayRef = target
      }
    }
    pendingRows = undefined
    resolve(toValue(toMap ? target : arrayRef))
  }

  function resolveRow(row: _CollectionRow) {
    if (pendingRows?.delete(row)) publishInitialSnapshotIfReady()
  }

  function rejectNested(error: unknown) {
    // Other rows may still be loading. Drop any hydrated snapshot immediately,
    // after discarding earlier SSR reads so a synchronous stop cannot restore them.
    const clearHydrated = Boolean(wait && pendingRows && isAccessDenied(error))
    reject(error)
    if (clearHydrated) ops.set(target, key, emptyValue())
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
        id: doc.id,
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
      if (!active) return
      ops.add(toValue(arrayRef), newIndex, data)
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
      if (!active) return
      if (oldIndex !== newIndex) {
        arraySubs.splice(oldIndex, 1)
        arraySubs.splice(newIndex, 0, row)
        reindexFrom(Math.min(oldIndex, newIndex))
      }
      ops.remove(array, oldIndex)
      ops.add(array, newIndex, data)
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
    let changed: boolean
    try {
      if (confirm) {
        confirm()
        confirm = undefined
        // Changes are relative to the ignored cache, even if only metadata changed.
        snapshot.docs.forEach((doc, newIndex) => {
          if (active) change.added({ doc, newIndex })
        })
        changed = snapshot.docs.length > 0
      } else {
        const changes = snapshot.docChanges(snapshotListenOptions)
        changes.forEach((c) => {
          if (active) change[c.type](c)
        })
        changed = changes.length > 0
      }
    } catch (error) {
      if (!active) throw error
      // later changes are relative to the ones that were not applied
      stop()
      onError(error)
      return
    } finally {
      processingChanges = false
    }
    // with wait, the first map is published once all of its rows are resolved
    if (active && toMap && changed && !(wait && pendingRows)) publishMap()
    publishInitialSnapshotIfReady()
  }

  function onError(error: unknown) {
    if (isAccessDenied(error)) {
      if (!options.isSSR) denySource(collection)
      arraySubs.forEach((row) => unsubscribeAll(row.subs))
      pendingRows = undefined
      reject(error)
      ops.set(target, key, emptyValue())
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

  function stop(reset?: FirestoreRefOptions['reset']) {
    active = false
    stopOnSnapshot()
    pendingRows = undefined
    if (reset) {
      const value = typeof reset === 'function' ? reset() : emptyValue()
      ops.set(target, key, value)
    }
    arraySubs.forEach((row) => stopSubscriptions(row.subs))
  }

  return stop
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
  resolve = callOnceWithArg(resolve, () => walkGet(target, key))
  let stopOnSnapshot = noop
  let confirm = !options.isSSR && pendingConfirmation(document)

  function onSnapshotCallback(snapshot: DocumentSnapshot<T>) {
    if (confirm) {
      if (snapshot.metadata.fromCache) return
      confirm()
      confirm = undefined
    }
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
      if (!subs.active) resolve(null)
    } else {
      unsubscribeAll(subs)
      ops.set(target, key, null)
      resolve(null)
    }
  }

  function onError(error: unknown) {
    if (isAccessDenied(error)) {
      if (!options.isSSR) denySource(document)
      unsubscribeAll(subs)
      reject(error)
      ops.set(target, key, null)
      return
    }
    reject(error)
  }

  if (options.once) {
    stopOnSnapshot = subscribeOnce(
      confirm ? getDocFromServer(document) : getDoc(document),
      onSnapshotCallback,
      onError
    )
  } else {
    // With unchanged data, only metadata signals server confirmation.
    stopOnSnapshot = confirm
      ? onSnapshot(
          document,
          { includeMetadataChanges: true },
          onSnapshotCallback,
          onError
        )
      : onSnapshot(document, onSnapshotCallback, onError)
  }

  return (reset?: FirestoreRefOptions['reset']) => {
    stopOnSnapshot()
    if (reset) {
      const value = typeof reset === 'function' ? reset() : null
      ops.set(target, key, value)
    }
    stopSubscriptions(subs)
  }
}
