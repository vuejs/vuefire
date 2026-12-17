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
import { useFirebaseApp, _getCurrentVueApp } from '../app'
import { noop, _Nullable, MaybeRefOrGetter, toValue } from '../shared'
import { getInitialValue, getInitialValueTarget } from '../ssr/initialState'
import { addPendingPromise } from '../ssr/plugin'

/**
 * Retrieves the Storage instance.
 *
 * @param name - name of the application
 * @returns the Database instance
 */
export function useFirebaseStorage(name?: string) {
  return getStorage(useFirebaseApp(name))
}

function isAccessDenied(error: unknown) {
  return (
    error != null &&
    typeof error === 'object' &&
    'code' in error &&
    (error.code === 'storage/unauthorized' ||
      error.code === 'storage/unauthenticated')
  )
}

/**
 * Retrieves a reactive download URL of a `StorageReference`. Updates automatically if the `StorageReference` changes.
 *
 * @param storageRef - StorageReference
 */
export function useStorageFileUrl(
  storageRef: MaybeRefOrGetter<_Nullable<StorageReference>>
) {
  const { url, refresh, promise } = bindFileUrl(storageRef)
  return { url, refresh, promise }
}

function bindFileUrl(
  storageRef: MaybeRefOrGetter<_Nullable<StorageReference>>
) {
  const initialSourceValue = toValue(storageRef)
  const firebaseApp = useFirebaseApp()
  const vueApp = _getCurrentVueApp()
  const url = ref<string | null>()
  url.value = getInitialValue(
    initialSourceValue,
    undefined,
    url.value,
    firebaseApp,
    vueApp
  ) as string
  const promise = shallowRef<Promise<string | null>>(Promise.resolve(null))
  let valueSource =
    url.value !== undefined ? initialSourceValue?.toString() : undefined
  let disposed = false
  // TODO: pending and error states?
  let removePendingPromise: ReturnType<typeof addPendingPromise> = noop
  let activePending:
    | {
        sourceKey: string
        resolve: (value: string | null) => void
      }
    | undefined

  function releasePending(reason?: 'denied') {
    const pending = activePending
    activePending = undefined
    const removed = removePendingPromise(reason)
    removePendingPromise = noop
    pending?.resolve(null)
    return removed
  }

  // Keep an active SSR wait connected when a newer request supersedes the first.
  function registerRequest(
    source: StorageReference,
    request: Promise<string | null>
  ) {
    if (disposed || promise.value !== request) return
    const sourceKey = source.toString()
    if (
      activePending &&
      (activePending.sourceKey !== sourceKey || !removePendingPromise('latest'))
    ) {
      releasePending()
    }
    if (!activePending) {
      removePendingPromise()
      let resolve!: (value: string | null) => void
      const tracked = new Promise<string | null>((r) => {
        resolve = r
      })
      activePending = { sourceKey, resolve }
      removePendingPromise = addPendingPromise(
        tracked,
        source,
        undefined,
        firebaseApp,
        vueApp
      )
    }
    const pending = activePending
    const finish = () => {
      if (disposed || promise.value !== request || activePending !== pending) {
        return
      }
      activePending = undefined
      pending.resolve(valueSource === sourceKey ? (url.value ?? null) : null)
    }
    request.then(finish, finish)
  }

  function clear(
    source: StorageReference,
    action: 'denied' | 'evict' | 'delete' = 'delete'
  ) {
    // A discarded read can still reject after another binding has reloaded.
    const removed = action !== 'evict' && releasePending('denied')
    const target = getInitialValueTarget(source, undefined, firebaseApp, vueApp)
    if (target && (action !== 'denied' || removed !== false))
      delete target.initialState[target.key]
    if (action === 'evict') return
    valueSource = undefined
    url.value = null
  }

  function refresh() {
    const storageSource = toValue(storageRef)
    if (storageSource) {
      const request = getDownloadURL(storageSource)
        .then((downloadUrl) => {
          if (disposed || promise.value !== request) return null
          valueSource = storageSource.toString()
          return (url.value = downloadUrl)
        })
        .catch((error) => {
          if (!disposed && promise.value === request && isAccessDenied(error)) {
            clear(storageSource, 'denied')
          }
          return null
        })
      promise.value = request
      registerRequest(storageSource, request)
    } else {
      releasePending()
      valueSource = undefined
      promise.value = Promise.resolve((url.value = null))
    }
    return promise.value
  }

  refresh()
  if (isRef(storageRef) || typeof storageRef === 'function') {
    watch(storageRef, refresh)
  }

  if (getCurrentScope()) {
    onScopeDispose(() => {
      disposed = true
      releasePending()
    })
  }
  if (getCurrentInstance()) {
    onServerPrefetch(() => promise.value)
  }

  return { url, refresh, promise, clear }
}

/**
 * Returns a reactive version of the metadata of a `StorageReference`. Updates automatically if the `StorageReference`
 * changes.
 *
 * @param storageRef - StorageReference
 */
export function useStorageFileMetadata(
  storageRef: MaybeRefOrGetter<_Nullable<StorageReference>>
) {
  const { metadata, update, refresh, promise } = bindFileMetadata(storageRef)
  return { metadata, update, refresh, promise }
}

function bindFileMetadata(
  storageRef: MaybeRefOrGetter<_Nullable<StorageReference>>
) {
  const initialSourceValue = toValue(storageRef)
  const firebaseApp = useFirebaseApp()
  const vueApp = _getCurrentVueApp()
  const metadata = shallowRef<FullMetadata | null>()
  // The URL and metadata share a storage reference but hydrate separately.
  const ssrKey = initialSourceValue
    ? 'm ' + initialSourceValue.toString()
    : undefined
  if (initialSourceValue) {
    metadata.value = getInitialValue(
      initialSourceValue,
      ssrKey,
      metadata.value,
      firebaseApp,
      vueApp
    ) as FullMetadata
  }
  const promise = shallowRef<Promise<FullMetadata | null>>(
    Promise.resolve(null)
  )
  let valueSource =
    metadata.value !== undefined ? initialSourceValue?.toString() : undefined
  let disposed = false
  let removePendingPromise: ReturnType<typeof addPendingPromise> = noop
  let activePending:
    | {
        sourceKey: string
        resolve: (
          value: FullMetadata | null | PromiseLike<FullMetadata | null>
        ) => void
        remove: ReturnType<typeof addPendingPromise>
        createdByUpdate: boolean
      }
    | undefined

  function releasePending(reason?: 'denied') {
    const pending = activePending
    activePending = undefined
    // Drop the previous read before the active update so removing the update
    // cannot republish an invalidated fallback from a consumed collector.
    const previous = removePendingPromise(reason)
    removePendingPromise = noop
    const removed = pending ? pending.remove(reason) : previous
    pending?.resolve(null)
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
    if (
      activePending &&
      (activePending.sourceKey !== sourceKey || !activePending.remove('latest'))
    ) {
      releasePending()
    }
    if (!activePending) {
      if (!fromUpdate) {
        removePendingPromise()
        removePendingPromise = noop
      }
      let resolve!: (
        value: FullMetadata | null | PromiseLike<FullMetadata | null>
      ) => void
      const tracked = new Promise<FullMetadata | null>((r) => {
        resolve = r
      })
      const remove = addPendingPromise(
        tracked,
        source,
        'm ' + sourceKey,
        firebaseApp,
        vueApp
      )
      activePending = {
        sourceKey,
        resolve,
        remove,
        createdByUpdate: fromUpdate,
      }
    } else if (!fromUpdate && activePending.createdByUpdate) {
      removePendingPromise()
      removePendingPromise = noop
      activePending.createdByUpdate = false
    }
    const pending = activePending
    const commit = () => {
      if (disposed || promise.value !== request || activePending !== pending) {
        return
      }
      activePending = undefined
      removePendingPromise()
      removePendingPromise = pending.remove
      pending.resolve(
        valueSource === sourceKey ? (metadata.value ?? null) : null
      )
    }
    const failUpdate = () => {
      if (disposed || promise.value !== request || activePending !== pending) {
        return
      }
      activePending = undefined
      const target = getInitialValueTarget(
        source,
        'm ' + sourceKey,
        firebaseApp,
        vueApp
      )
      const hasCached = Boolean(
        target &&
          Object.prototype.hasOwnProperty.call(target.initialState, target.key)
      )
      // Re-check the SSR cache on the next microtask so a sibling read denied
      // in the same turn invalidates the fallback value seen by SSR waiters.
      const cached = hasCached
        ? Promise.resolve().then(() => {
            if (
              target &&
              Object.prototype.hasOwnProperty.call(
                target.initialState,
                target.key
              )
            ) {
              return target.initialState[target.key] as FullMetadata | null
            }
            if (removePendingPromise === pending.remove) {
              removePendingPromise = noop
            }
            pending.remove()
            return null
          })
        : null
      if (valueSource !== sourceKey) {
        if (pending.createdByUpdate || hasCached) {
          pending.remove()
        } else {
          removePendingPromise()
          removePendingPromise = pending.remove
        }
        pending.resolve(cached)
        return
      }
      // A denied write does not prove lost read access, so keep local metadata,
      // but never recreate an SSR entry deleted by a denied read.
      if (pending.createdByUpdate || !hasCached) {
        pending.remove()
      } else {
        removePendingPromise()
        removePendingPromise = pending.remove
      }
      pending.resolve(cached)
    }
    // a failed update must not fail the render
    request.then(commit, fromUpdate ? failUpdate : commit)
  }

  function clear(
    source: StorageReference,
    action: 'denied' | 'evict' | 'delete' = 'delete'
  ) {
    const removed = action !== 'evict' && releasePending('denied')
    const target = getInitialValueTarget(
      source,
      'm ' + source.toString(),
      firebaseApp,
      vueApp
    )
    if (target && (action !== 'denied' || removed !== false))
      delete target.initialState[target.key]
    if (action === 'evict') return
    valueSource = undefined
    metadata.value = null
  }

  function refresh() {
    const storageSource = toValue(storageRef)
    if (storageSource) {
      const request = getMetadata(storageSource)
        .then((data) => {
          if (disposed || promise.value !== request) return null
          valueSource = storageSource.toString()
          return (metadata.value = data)
        })
        .catch((error) => {
          if (!disposed && promise.value === request && isAccessDenied(error)) {
            // Clearing the value can synchronously stop this binding, which
            // would restore an earlier read. Discard those first.
            clear(storageSource, 'denied')
          }
          return null
        })
      promise.value = request
      registerRequest(storageSource, request)
    } else {
      releasePending()
      valueSource = undefined
      promise.value = Promise.resolve((metadata.value = null))
    }
    return promise.value
  }

  function update(newMetadata: SettableMetadata) {
    const storageSource = toValue(storageRef)
    if (storageSource) {
      const request = updateMetadata(storageSource, newMetadata).then(
        (newData) => {
          if (disposed || promise.value !== request) return null
          valueSource = storageSource.toString()
          return (metadata.value = newData)
        }
      )
      promise.value = request
      registerRequest(storageSource, request, true)
    } else if (process.env.NODE_ENV !== 'production') {
      console.warn('[VueFire]: "update()" called with no storage source.')
    }
    return promise.value
  }

  refresh()
  if (isRef(storageRef) || typeof storageRef === 'function') {
    watch(storageRef, refresh)
  }

  if (getCurrentScope()) {
    onScopeDispose(() => {
      disposed = true
      releasePending()
    })
  }
  if (getCurrentInstance()) {
    onServerPrefetch(() => promise.value)
  }

  return { metadata, update, refresh, promise, clear }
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
  const {
    url,
    refresh: refreshUrl,
    promise: urlRequest,
    clear: clearUrl,
  } = bindFileUrl(storageRef)
  const {
    metadata,
    update: updateMetadata,
    refresh: refreshMetadata,
    promise: metadataRequest,
    clear: clearMetadata,
  } = bindFileMetadata(storageRef)

  const uploadTask = shallowRef<UploadTask | null>()
  const snapshot = shallowRef<UploadTaskSnapshot | null>()
  const uploadError = shallowRef<StorageError | null>()

  const uploadProgress = computed(() => {
    const snap = toValue(snapshot)
    return snap ? snap.bytesTransferred / snap.totalBytes : null
  })

  // unsubscribe from the task
  let unsub = noop
  // Different references can point to the same bucket and path.
  const pendingDeletes = new Set<string>()
  // Switching files detaches the visible task but does not stop its upload.
  const pendingUploads = new Map<string, Set<UploadTask>>()
  let disposed = false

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

    uploadError.value = null
    snapshot.value = null
    uploadTask.value = null
    url.value = null
    metadata.value = null
    unsub()

    if (storageSource) {
      const newTask = uploadBytesResumable(storageSource, newData, newMetadata)
      const key = storageSource.toString()
      const uploads = pendingUploads.get(key) ?? new Set<UploadTask>()
      uploads.add(newTask)
      pendingUploads.set(key, uploads)
      uploadTask.value = newTask
      snapshot.value = newTask.snapshot

      unsub = newTask.on('state_changed', (newSnapshot) => {
        if (uploadTask.value === newTask) snapshot.value = newSnapshot
      })

      return newTask
        .then((finalSnapshot) => {
          if (uploadTask.value !== newTask) return
          metadata.value = finalSnapshot.metadata
          // get the new download URL
          refreshUrl()
        })
        .catch((err) => {
          if (uploadTask.value === newTask) uploadError.value = err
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
    pendingDeletes.add(key)
    try {
      await deleteObject(storageSource)
    } finally {
      pendingDeletes.delete(key)
    }
    // A queued watcher may still belong to a change made before deletion.
    const current = !disposed && toValue(storageRef)?.toString() === key
    if (!current) {
      // Only evict the deleted file from SSR. The live reads belong to another file.
      clearUrl(storageSource, 'evict')
      clearMetadata(storageSource, 'evict')
      return
    }

    // Supersede pending reads so a late response cannot restore a deleted file.
    urlRequest.value = Promise.resolve(null)
    metadataRequest.value = Promise.resolve(null)
    clearUrl(storageSource)
    clearMetadata(storageSource)
    snapshot.value = null
    uploadError.value = null
  }

  function refresh() {
    return Promise.all([refreshUrl(), refreshMetadata()])
  }

  if (isRef(storageRef) || typeof storageRef === 'function') {
    watch(storageRef, (storageSource) => {
      // The URL and metadata composables already refresh on source changes.
      unsub()
      if (!storageSource && uploadTask.value) cancelUpload(uploadTask.value)
      uploadTask.value = null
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
    metadata,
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
