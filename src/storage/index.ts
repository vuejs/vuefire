import type { FirebaseApp } from 'firebase/app'
import {
  getStorage,
  StorageReference,
  updateMetadata,
  uploadBytesResumable,
  deleteObject,
  getDownloadURL,
  getMetadata,
  UploadMetadata,
  UploadTask,
  UploadTaskSnapshot,
  StorageError,
  SettableMetadata,
  FullMetadata,
} from 'firebase/storage'
import {
  type App,
  computed,
  getCurrentInstance,
  getCurrentScope,
  isRef,
  onScopeDispose,
  onServerPrefetch,
  ref,
  shallowRef,
  watch,
} from 'vue-demi'
import { useFirebaseApp } from '../app'
import { noop, _Nullable, MaybeRefOrGetter, toValue } from '../shared'
import { getInitialValue, getInitialValueTarget } from '../ssr/initialState'
import { createReadScopeResolver } from '../ssr/scope'
import { createStorageRead, denyLiveRead } from '../ssr/plugin'

/**
 * Retrieves the Storage instance.
 *
 * @param name - name of the application
 * @returns the Database instance
 */
export function useFirebaseStorage(name?: string) {
  return getStorage(useFirebaseApp(name))
}

function getReadInvalidation(error: unknown) {
  if (!error || typeof error !== 'object' || !('code' in error)) return
  if (error.code === 'storage/object-not-found') return 'missing'
  if (
    error.code === 'storage/unauthorized' ||
    error.code === 'storage/unauthenticated'
  )
    return 'denied'
}

type ReadOwner = App | FirebaseApp
type TrackRead = (
  kind: 'url' | 'metadata',
  key: string,
  owner: ReadOwner
) => void

/**
 * Retrieves a reactive download URL of a `StorageReference`. Updates automatically if the `StorageReference` changes.
 * `pending` and `error` describe the latest request. The promise resolves to `null` when a request fails.
 *
 * @param storageRef - StorageReference
 */
export function useStorageFileUrl(
  storageRef: MaybeRefOrGetter<_Nullable<StorageReference>>
) {
  const { url, pending, error, refresh, promise } = bindFileUrl(storageRef)
  return { url, pending, error, refresh, promise }
}

type StorageRead = ReturnType<typeof createStorageRead>

const NO_INITIAL_VALUE = Symbol()

/** Loading and error state of the latest request of a binding. */
function createRequestState() {
  const pending = ref(false)
  const error = shallowRef<StorageError>()
  return {
    pending,
    error,
    // Publishing the promise or pending flag can synchronously start another request.
    start(isCurrent: () => boolean, isPending: boolean) {
      if (isCurrent()) pending.value = isPending
      if (isCurrent()) error.value = undefined
    },
    // A synchronous watcher can start another request between the two writes.
    settle(isCurrent: () => boolean, reason?: unknown) {
      if (isCurrent()) error.value = reason as StorageError | undefined
      if (isCurrent()) pending.value = false
    },
  }
}

function bindFileUrl(
  storageRef: MaybeRefOrGetter<_Nullable<StorageReference>>,
  trackRead?: TrackRead
) {
  const initialSourceValue = toValue(storageRef)
  const firebaseApp = useFirebaseApp()
  const getScope = createReadScopeResolver(firebaseApp)
  let scope = initialSourceValue ? getScope() : undefined
  let readKey: string | undefined
  const url = ref<string | null>()
  const initialValue = getInitialValue(
    initialSourceValue,
    undefined,
    NO_INITIAL_VALUE,
    firebaseApp,
    scope
  )
  const hasInitialValue = initialValue !== NO_INITIAL_VALUE
  if (hasInitialValue) url.value = initialValue as string
  const state = createRequestState()
  const promise = shallowRef<Promise<string | null>>(Promise.resolve(null))
  let disposed = false
  let removePendingPromise: StorageRead['remove'] = noop
  let activePending: StorageRead | undefined

  function releasePending(reason?: 'denied') {
    const pending = activePending
    activePending = undefined
    const removed = removePendingPromise(reason)
    removePendingPromise = noop
    pending?.cancel()
    return removed
  }

  // Keep an active SSR wait connected when a newer request supersedes the first.
  function registerRequest(
    source: StorageReference,
    request: Promise<string | null>
  ) {
    if (disposed || promise.value !== request) return
    const sourceKey = source.toString()
    const nextScope = getScope()
    trackRead?.('url', sourceKey, nextScope)
    if (
      scope !== nextScope ||
      (activePending &&
        (readKey !== sourceKey || !activePending.remove('latest')))
    ) {
      releasePending()
    }
    if (!activePending) {
      removePendingPromise()
      scope = nextScope
      readKey = sourceKey
      activePending = createStorageRead(source, undefined, firebaseApp, scope)
      removePendingPromise = activePending.remove
    }
    const pending = activePending
    const finish = (value: string | null) => {
      if (disposed || promise.value !== request || activePending !== pending) {
        return
      }
      activePending = undefined
      pending.finish(value)
    }
    request.then(finish)
  }

  function clear(source: StorageReference, action: 'missing' | 'denied') {
    // A discarded read can still reject after another binding has reloaded.
    const removed = releasePending('denied')
    const target = getInitialValueTarget(source, undefined, firebaseApp, scope)
    if (target && removed !== false) delete target.initialState[target.key]
    // Keep the initial undefined value when the file never loaded.
    if (action !== 'missing' || url.value !== undefined) url.value = null
  }

  function refresh(isPending = true) {
    const storageSource = toValue(storageRef)
    if (storageSource) {
      const isCurrent = () => !disposed && promise.value === request
      const request = getDownloadURL(storageSource)
        .then((downloadUrl) => {
          if (!isCurrent()) return null
          url.value = downloadUrl
          state.settle(isCurrent)
          return downloadUrl
        })
        .catch((error) => {
          if (!isCurrent()) return null
          const reason = getReadInvalidation(error)
          if (reason) clear(storageSource, reason)
          state.settle(isCurrent, error)
          return null
        })
      promise.value = request
      registerRequest(storageSource, request)
      state.start(isCurrent, isPending)
      return request
    }
    releasePending()
    const request = (promise.value = Promise.resolve(null))
    url.value = null
    state.start(() => !disposed && promise.value === request, false)
    return request
  }

  // The server already rendered a hydrated value without a loading state.
  refresh(!hasInitialValue)
  if (isRef(storageRef) || typeof storageRef === 'function') {
    watch(storageRef, () => refresh())
  }

  if (getCurrentScope()) {
    onScopeDispose(() => {
      disposed = true
      releasePending()
      state.pending.value = false
    })
  }
  if (getCurrentInstance()) {
    onServerPrefetch(() => promise.value)
  }

  return {
    url,
    pending: state.pending,
    error: state.error,
    refresh: () => refresh(),
    promise,
    firebaseApp,
    getScope,
    cancelDeleted(key: string, current: boolean) {
      if (!current && key !== readKey) return
      const cancelled = (promise.value = Promise.resolve(null))
      releasePending()
      return () =>
        state.start(() => !disposed && promise.value === cancelled, false)
    },
  }
}

/**
 * Returns a reactive version of the metadata of a `StorageReference`. Updates automatically if the `StorageReference`
 * changes. `pending` and `error` describe the latest request, including updates. `refresh()` resolves to `null` when a
 * read fails, `update()` rejects.
 *
 * @param storageRef - StorageReference
 */
export function useStorageFileMetadata(
  storageRef: MaybeRefOrGetter<_Nullable<StorageReference>>
) {
  const { metadata, pending, error, update, refresh, promise } =
    bindFileMetadata(storageRef)
  return { metadata, pending, error, update, refresh, promise }
}

function bindFileMetadata(
  storageRef: MaybeRefOrGetter<_Nullable<StorageReference>>,
  trackRead?: TrackRead
) {
  const initialSourceValue = toValue(storageRef)
  const firebaseApp = useFirebaseApp()
  const getScope = createReadScopeResolver(firebaseApp)
  let scope = initialSourceValue ? getScope() : undefined
  let readKey: string | undefined
  const metadata = shallowRef<FullMetadata | null>()
  // The URL and metadata share a storage reference but hydrate separately.
  const ssrKey = initialSourceValue
    ? 'm ' + initialSourceValue.toString()
    : undefined
  const initialValue = getInitialValue(
    initialSourceValue,
    ssrKey,
    NO_INITIAL_VALUE,
    firebaseApp,
    scope
  )
  const hasInitialValue = initialValue !== NO_INITIAL_VALUE
  if (hasInitialValue) metadata.value = initialValue as FullMetadata
  const state = createRequestState()
  const promise = shallowRef<Promise<FullMetadata | null>>(
    Promise.resolve(null)
  )
  let disposed = false
  let removePendingPromise: StorageRead['remove'] = noop
  let activePending: (StorageRead & { createdByUpdate: boolean }) | undefined
  let latestIsRead = false

  function releasePending(reason?: 'denied') {
    const pending = activePending
    activePending = undefined
    // Drop the previous read before the active update so removing the update
    // cannot republish an invalidated fallback from a consumed collector.
    const previous = removePendingPromise(reason)
    removePendingPromise = noop
    const removed = pending ? pending.remove(reason) : previous
    pending?.cancel()
    return removed
  }

  // Keep an active SSR wait connected when a newer request supersedes the first.
  function registerRequest(
    source: StorageReference,
    request: Promise<FullMetadata | null>,
    fromUpdate = false
  ) {
    if (disposed || promise.value !== request) return
    const sourceKey = source.toString()
    const nextScope = getScope()
    trackRead?.('metadata', sourceKey, nextScope)
    if (
      scope !== nextScope ||
      (activePending &&
        (readKey !== sourceKey || !activePending.remove('latest')))
    ) {
      releasePending()
    }
    if (!activePending) {
      scope = nextScope
      readKey = sourceKey
      if (!fromUpdate) {
        removePendingPromise()
        removePendingPromise = noop
      }
      activePending = {
        ...createStorageRead(source, 'm ' + sourceKey, firebaseApp, scope),
        createdByUpdate: fromUpdate,
      }
    } else if (!fromUpdate && activePending.createdByUpdate) {
      removePendingPromise()
      removePendingPromise = noop
      activePending.createdByUpdate = false
    }
    const pending = activePending
    const finish = (value: FullMetadata | null) => {
      if (disposed || promise.value !== request || activePending !== pending) {
        return
      }
      activePending = undefined
      if (value === null && pending.createdByUpdate) {
        // A failed write alone says nothing about read access. Leave the
        // previous registration and the binding's local metadata intact.
        pending.remove()
      } else {
        removePendingPromise()
        removePendingPromise = pending.remove
      }
      pending.finish(value)
    }
    request.then(finish, () => finish(null))
  }

  function clear(source: StorageReference, action: 'missing' | 'denied') {
    const removed = releasePending('denied')
    const target = getInitialValueTarget(
      source,
      'm ' + source.toString(),
      firebaseApp,
      scope
    )
    if (target && removed !== false) delete target.initialState[target.key]
    if (action !== 'missing' || metadata.value !== undefined)
      metadata.value = null
  }

  function refresh(isPending = true) {
    const storageSource = toValue(storageRef)
    if (storageSource) {
      const isCurrent = () => !disposed && promise.value === request
      const request = getMetadata(storageSource)
        .then((data) => {
          if (!isCurrent()) return null
          metadata.value = data
          state.settle(isCurrent)
          return data
        })
        .catch((error) => {
          if (!isCurrent()) return null
          const reason = getReadInvalidation(error)
          if (reason) {
            // Clearing the value can synchronously stop this binding, which
            // would restore an earlier read. Discard those first.
            clear(storageSource, reason)
          }
          state.settle(isCurrent, error)
          return null
        })
      latestIsRead = true
      promise.value = request
      registerRequest(storageSource, request)
      state.start(isCurrent, isPending)
      return request
    }
    releasePending()
    const request = (promise.value = Promise.resolve(null))
    metadata.value = null
    state.start(() => !disposed && promise.value === request, false)
    return request
  }

  function update(newMetadata: SettableMetadata) {
    const storageSource = toValue(storageRef)
    if (storageSource) {
      const isCurrent = () => !disposed && promise.value === request
      const request: Promise<FullMetadata | null> = updateMetadata(
        storageSource,
        newMetadata
      ).then(
        (newData) => {
          if (!isCurrent()) return null
          metadata.value = newData
          state.settle(isCurrent)
          return newData
        },
        (error) => {
          state.settle(isCurrent, error)
          return Promise.reject(error)
        }
      )
      latestIsRead = false
      promise.value = request
      registerRequest(storageSource, request, true)
      state.start(isCurrent, true)
      return request
    } else if (process.env.NODE_ENV !== 'production') {
      console.warn('[VueFire]: "update()" called with no storage source.')
    }
    return promise.value
  }

  // The server already rendered a hydrated value without a loading state.
  refresh(!hasInitialValue)
  if (isRef(storageRef) || typeof storageRef === 'function') {
    watch(storageRef, () => refresh())
  }

  if (getCurrentScope()) {
    onScopeDispose(() => {
      disposed = true
      releasePending()
      state.pending.value = false
    })
  }
  if (getCurrentInstance()) {
    onServerPrefetch(() => promise.value)
  }

  return {
    metadata,
    pending: state.pending,
    error: state.error,
    update,
    refresh: () => refresh(),
    onUpload(phase: 'start' | 'success') {
      // An upload supersedes reads of the old file, but not an update error.
      if (!latestIsRead) return
      if (phase === 'success' && activePending) refresh()
      else state.error.value = undefined
    },
    promise,
    cancelDeleted(key: string, current: boolean) {
      if (!current && key !== readKey) return
      const cancelled = (promise.value = Promise.resolve(null))
      releasePending()
      return () =>
        state.start(() => !disposed && promise.value === cancelled, false)
    },
  }
}

function cancelUpload(task: UploadTask) {
  // Some Storage SDK versions ignore cancel() once a task is fully paused.
  if (task.snapshot.state === 'paused') task.resume()
  task.cancel()
}

/**
 * Reactive information (url, metadata) of a `StorageReference`. Allows updating and deleting the storage object.
 *
 * @param storageRef - StorageReference
 */
export function useStorageFile(
  storageRef: MaybeRefOrGetter<_Nullable<StorageReference>>
) {
  // Different references can point to the same bucket and path.
  const pendingDeletes = new Map<string, Set<ReadOwner>>()
  // Updating metadata can target a different file from the last URL read.
  // Keep only the two active paths, including earlier apps for the same file.
  const paths = { url: '', metadata: '' }
  const caches = new Map<string, Set<Pick<WeakRef<ReadOwner>, 'deref'>>>()
  const trackRead: TrackRead = (kind, key, owner) => {
    pendingDeletes.get(key)?.add(owner)
    const previousKey = paths[kind]
    paths[kind] = key
    if (previousKey !== paths.url && previousKey !== paths.metadata)
      caches.delete(previousKey)
    let readOwners = caches.get(key)
    if (!readOwners) {
      readOwners = new Set()
      caches.set(key, readOwners)
    }
    for (const ref of readOwners) {
      const previous = ref.deref()
      if (previous === owner) return
      if (!previous) readOwners.delete(ref)
    }
    readOwners.add(
      typeof WeakRef === 'undefined'
        ? { deref: () => owner }
        : new WeakRef(owner)
    )
  }
  const {
    url,
    pending: urlPending,
    error: urlError,
    refresh: refreshUrl,
    promise: urlPromise,
    firebaseApp,
    getScope,
    cancelDeleted: cancelUrl,
  } = bindFileUrl(storageRef, trackRead)
  const {
    metadata,
    pending: metadataPending,
    error: metadataError,
    update: updateMetadata,
    refresh: refreshMetadata,
    promise: metadataPromise,
    onUpload: onMetadataUpload,
    cancelDeleted: cancelMetadata,
  } = bindFileMetadata(storageRef, trackRead)

  const uploadTask = shallowRef<UploadTask | null>()
  const snapshot = shallowRef<UploadTaskSnapshot | null>()
  const uploadError = shallowRef<StorageError | null>()

  const uploadProgress = computed(() => {
    const snap = toValue(snapshot)
    return snap ? snap.bytesTransferred / snap.totalBytes : null
  })

  // unsubscribe from the task
  let unsub = noop
  let isUploadCurrent = () => false
  // Switching files detaches the visible task but does not stop its upload.
  const pendingUploads = new Map<string, Set<UploadTask>>()
  let disposed = false

  function setUploadTask(task: UploadTask | null) {
    uploadTask.value = task
    if (uploadTask.value !== task) return
    snapshot.value = task?.snapshot ?? null
    uploadError.value = null
    url.value = null
    metadata.value = null
    urlError.value = undefined
    onMetadataUpload('start')
  }

  function upload(
    newData: Blob | Uint8Array | ArrayBuffer,
    newMetadata?: UploadMetadata
  ) {
    const storageSource = toValue(storageRef)
    if (storageSource && pendingDeletes.has(storageSource.toString())) {
      return Promise.reject(
        new Error(
          '[VueFire]: Wait for the deletion to finish before uploading.'
        )
      )
    }
    const currentTask = toValue(uploadTask)

    // cancel previous task
    if (currentTask) {
      cancelUpload(currentTask)
    }

    unsub()

    if (storageSource) {
      const newTask = uploadBytesResumable(storageSource, newData, newMetadata)
      // A synchronous watcher can try to delete the file on any state change.
      const key = storageSource.toString()
      const uploads = pendingUploads.get(key) ?? new Set<UploadTask>()
      uploads.add(newTask)
      pendingUploads.set(key, uploads)
      // A getter can switch files without notifying the source watcher.
      const isCurrent = () => {
        if (uploadTask.value !== newTask) return false
        const currentSource = toValue(storageRef)
        return (
          currentSource?.storage === storageSource.storage &&
          currentSource.toString() === key
        )
      }
      unsub = newTask.on('state_changed', (newSnapshot) => {
        if (isCurrent()) snapshot.value = newSnapshot
      })
      isUploadCurrent = isCurrent
      setUploadTask(newTask)

      return newTask
        .then((finalSnapshot) => {
          if (!isCurrent()) return
          // Requests started once the metadata is published are up to date.
          const urlRequest = urlPromise.value
          const metadataRequest = metadataPromise.value
          metadata.value = finalSnapshot.metadata
          if (isCurrent() && metadataPromise.value === metadataRequest)
            onMetadataUpload('success')
          if (isCurrent() && urlPromise.value === urlRequest) refreshUrl()
        })
        .catch((err) => {
          if (isCurrent()) uploadError.value = err
          // propagate the error
          return Promise.reject(err)
        })
        .finally(() => {
          uploads.delete(newTask)
          if (!uploads.size) pendingUploads.delete(key)
          if (uploadTask.value !== newTask) return
          unsub()
          uploadTask.value = null
        })
    }
    setUploadTask(null)
  }

  async function _deleteObject() {
    const storageSource = toValue(storageRef)
    if (!storageSource) return
    const key = storageSource.toString()
    if (pendingUploads.has(key)) {
      throw new Error(
        '[VueFire]: Wait for the upload to finish before deleting the file.'
      )
    }

    if (pendingDeletes.has(key)) {
      throw new Error(
        '[VueFire]: Wait for the deletion to finish before deleting again.'
      )
    }
    // Remember the deleting app and each app that read this file through
    // this binding, even if a watcher moves on before the delete finishes.
    const owners = new Set([getScope()])
    for (const ref of caches.get(key) ?? []) {
      const owner = ref.deref()
      if (owner) owners.add(owner)
    }
    pendingDeletes.set(key, owners)
    try {
      await deleteObject(storageSource)
    } finally {
      pendingDeletes.delete(key)
    }
    caches.delete(key)
    for (const owner of owners) {
      for (const id of [key, 'm ' + key]) {
        const target = getInitialValueTarget(
          storageSource,
          id,
          firebaseApp,
          owner
        )
        if (target) {
          denyLiveRead(target.id, firebaseApp, owner)
          delete target.initialState[target.key]
        }
      }
    }
    if (disposed) return
    // A getter can switch files without starting the next read.
    const current = toValue(storageRef)?.toString() === key
    // Cancel both requests before a synchronous watcher can start another.
    const clearUrl = cancelUrl(key, current)
    const clearMetadata = cancelMetadata(key, current)
    if (clearUrl) url.value = null
    if (clearMetadata) metadata.value = null
    clearUrl?.()
    clearMetadata?.()
    // A task still active here belongs to another file or a newer upload.
    if (!current || uploadTask.value) return
    snapshot.value = null
    uploadError.value = null
  }

  function refresh() {
    return Promise.all([refreshUrl(), refreshMetadata()])
  }

  if (isRef(storageRef) || typeof storageRef === 'function') {
    watch(storageRef, (storageSource) => {
      // The URL and metadata composables already refresh on source changes.
      // A synchronous watcher can then upload to the new file before this runs.
      if (isUploadCurrent()) return
      unsub()
      if (!storageSource && uploadTask.value) cancelUpload(uploadTask.value)
      uploadTask.value = null
      if (uploadTask.value) return
      snapshot.value = null
      uploadError.value = null
    })
  }

  // remove the task subscription
  if (getCurrentScope()) {
    onScopeDispose(() => {
      disposed = true
      unsub()
      uploadTask.value = null
    })
  }

  return {
    url,
    urlPending,
    urlError,
    metadata,
    metadataPending,
    metadataError,
    snapshot,

    uploadTask,
    uploadError,
    uploadProgress,
    upload,
    updateMetadata,
    deleteObject: _deleteObject,

    refresh,
    // promise,
  }
}

// DEPRECATION

/**
 * @deprecated use `useFirebaseStorage()` instead
 */
export const useStorage = useFirebaseStorage

/**
 * @deprecated use `useStorageFileUrl()` instead
 */
export const useStorageUrl = useStorageFileUrl

/**
 * @deprecated use `useStorageFileMetadata()` instead
 */
export const useStorageMetadata = useStorageFileMetadata

/**
 * @deprecated use `useStorageFile()` instead
 */
export const useStorageObject = useStorageFile
