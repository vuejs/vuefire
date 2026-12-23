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
 *
 * @param storageRef - StorageReference
 */
export function useStorageFileUrl(
  storageRef: MaybeRefOrGetter<_Nullable<StorageReference>>
) {
  const { url, refresh, promise } = bindFileUrl(storageRef)
  return { url, refresh, promise }
}

type StorageRead = ReturnType<typeof createStorageRead>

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
  url.value = getInitialValue(
    initialSourceValue,
    undefined,
    url.value,
    firebaseApp,
    scope
  ) as string
  const promise = shallowRef<Promise<string | null>>(Promise.resolve(null))
  let disposed = false
  // TODO: pending and error states?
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

  function refresh() {
    const storageSource = toValue(storageRef)
    if (storageSource) {
      const request = getDownloadURL(storageSource)
        .then((downloadUrl) => {
          if (disposed || promise.value !== request) return null
          return (url.value = downloadUrl)
        })
        .catch((error) => {
          if (disposed || promise.value !== request) return null
          const reason = getReadInvalidation(error)
          if (reason) clear(storageSource, reason)
          return null
        })
      promise.value = request
      registerRequest(storageSource, request)
    } else {
      releasePending()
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

  return {
    url,
    refresh,
    promise,
    firebaseApp,
    getScope,
    cancelDeleted(key: string, current: boolean) {
      if (!current && key !== readKey) return false
      promise.value = Promise.resolve(null)
      releasePending()
      return true
    },
  }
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
  if (initialSourceValue) {
    metadata.value = getInitialValue(
      initialSourceValue,
      ssrKey,
      metadata.value,
      firebaseApp,
      scope
    ) as FullMetadata
  }
  const promise = shallowRef<Promise<FullMetadata | null>>(
    Promise.resolve(null)
  )
  let disposed = false
  let removePendingPromise: StorageRead['remove'] = noop
  let activePending: (StorageRead & { createdByUpdate: boolean }) | undefined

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

  function refresh() {
    const storageSource = toValue(storageRef)
    if (storageSource) {
      const request = getMetadata(storageSource)
        .then((data) => {
          if (disposed || promise.value !== request) return null
          return (metadata.value = data)
        })
        .catch((error) => {
          if (disposed || promise.value !== request) return null
          const reason = getReadInvalidation(error)
          if (reason) {
            // Clearing the value can synchronously stop this binding, which
            // would restore an earlier read. Discard those first.
            clear(storageSource, reason)
          }
          return null
        })
      promise.value = request
      registerRequest(storageSource, request)
    } else {
      releasePending()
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

  return {
    metadata,
    update,
    refresh,
    promise,
    cancelDeleted(key: string, current: boolean) {
      if (!current && key !== readKey) return false
      promise.value = Promise.resolve(null)
      releasePending()
      return true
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
    refresh: refreshUrl,
    firebaseApp,
    getScope,
    cancelDeleted: cancelUrl,
  } = bindFileUrl(storageRef, trackRead)
  const {
    metadata,
    update: updateMetadata,
    refresh: refreshMetadata,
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
    if (!current) return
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
