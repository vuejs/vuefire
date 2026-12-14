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

  // A superseded request resolves to null, so SSR must follow the latest one.
  function registerRequest(source: StorageReference) {
    if (disposed) return
    removePendingPromise()
    const sourceKey = source.toString()
    removePendingPromise = addPendingPromise(
      promise.value.then(() =>
        valueSource === sourceKey ? (url.value ?? null) : null
      ),
      source,
      undefined,
      firebaseApp,
      vueApp
    )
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
            // Clearing the value can synchronously stop this binding, which
            // would restore an earlier read. Discard those first.
            removePendingPromise('denied')
            const target = getInitialValueTarget(
              storageSource,
              undefined,
              firebaseApp,
              vueApp
            )
            if (target) delete target.initialState[target.key]
            valueSource = undefined
            url.value = null
          }
          return null
        })
      promise.value = request
      registerRequest(storageSource)
    } else {
      removePendingPromise()
      removePendingPromise = noop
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
      removePendingPromise()
    })
  }
  if (getCurrentInstance()) {
    onServerPrefetch(() => promise.value)
  }

  return { url, refresh, promise }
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

  // A superseded request resolves to null, so SSR must follow the latest one.
  function registerRequest(source: StorageReference) {
    if (disposed) return
    removePendingPromise()
    const sourceKey = source.toString()
    const currentValue = () =>
      valueSource === sourceKey ? (metadata.value ?? null) : null
    removePendingPromise = addPendingPromise(
      // a failed update must not fail the render
      promise.value.then(currentValue, currentValue),
      source,
      'm ' + sourceKey,
      firebaseApp,
      vueApp
    )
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
            removePendingPromise('denied')
            const target = getInitialValueTarget(
              storageSource,
              'm ' + storageSource.toString(),
              firebaseApp,
              vueApp
            )
            if (target) delete target.initialState[target.key]
            valueSource = undefined
            metadata.value = null
          }
          return null
        })
      promise.value = request
      registerRequest(storageSource)
    } else {
      removePendingPromise()
      removePendingPromise = noop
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
      registerRequest(storageSource)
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
      removePendingPromise()
    })
  }
  if (getCurrentInstance()) {
    onServerPrefetch(() => promise.value)
  }

  return { metadata, update, refresh, promise }
}

/**
 * Reactive information (url, metadata) of a `StorageReference`. Allows updating and deleting the storage object.
 *
 * @param storageRef - StorageReference
 */
export function useStorageFile(
  storageRef: MaybeRefOrGetter<_Nullable<StorageReference>>
) {
  const { url, refresh: refreshUrl } = useStorageFileUrl(storageRef)
  const {
    metadata,
    update: updateMetadata,
    refresh: refreshMetadata,
  } = useStorageFileMetadata(storageRef)

  const uploadTask = shallowRef<UploadTask | null>()
  const snapshot = shallowRef<UploadTaskSnapshot | null>()
  const uploadError = shallowRef<StorageError | null>()

  const uploadProgress = computed(() => {
    const snap = toValue(snapshot)
    return snap ? snap.bytesTransferred / snap.totalBytes : null
  })

  // unsubscribe from the task
  let unsub = noop

  function upload(
    newData: Blob | Uint8Array | ArrayBuffer,
    newMetadata?: UploadMetadata
  ) {
    const storageSource = toValue(storageRef)
    const currentTask = toValue(uploadTask)

    // cancel previous task
    if (currentTask) {
      currentTask.cancel()
    }

    uploadError.value = null
    snapshot.value = null
    uploadTask.value = null
    url.value = null
    metadata.value = null
    unsub()

    if (storageSource) {
      const newTask = uploadBytesResumable(storageSource, newData, newMetadata)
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
          if (uploadTask.value !== newTask) return
          unsub()
          uploadTask.value = null
        })
    }
  }

  function _deleteObject() {
    const storageSource = toValue(storageRef)
    if (storageSource) {
      deleteObject(storageSource)
      metadata.value = null
      url.value = null
      unsub()
      snapshot.value = null
      uploadTask.value = null
    }
  }

  function refresh() {
    return Promise.all([refreshUrl(), refreshMetadata()])
  }

  if (isRef(storageRef) || typeof storageRef === 'function') {
    watch(storageRef, (storageSource) => {
      // The URL and metadata composables already refresh on source changes.
      unsub()
      if (!storageSource) uploadTask.value?.cancel()
      uploadTask.value = null
      snapshot.value = null
      uploadError.value = null
    })
  }

  // remove the task subscription
  if (getCurrentScope()) {
    onScopeDispose(() => {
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
