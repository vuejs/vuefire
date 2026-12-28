import {
  list,
  ref as createStorageRef,
  type ListResult,
  type StorageReference,
} from 'firebase/storage'
import {
  computed,
  getCurrentInstance,
  getCurrentScope,
  isRef,
  onScopeDispose,
  onServerPrefetch,
  shallowRef,
  watch,
} from 'vue-demi'
import { useFirebaseApp } from '../app'
import { _Nullable, MaybeRefOrGetter, toValue } from '../shared'
import { getInitialValue, getInitialValueTarget } from '../ssr/initialState'
import { createReadScopeResolver } from '../ssr/scope'
import { createStorageRead } from '../ssr/plugin'
import { NO_INITIAL_VALUE, createRequestState } from './requestState'

export interface UseStorageListOptions {
  /**
   * Number of files and folders per page, from 1 to 1000.
   *
   * @defaultValue `1000`
   */
  maxResults?: number
}

/** The files and folders added by one request. */
export type StorageListPage = Pick<ListResult, 'items' | 'prefixes'>

/** First page in the SSR state. References cannot be serialized. */
export interface StorageListState {
  items: string[]
  prefixes: string[]
  nextPageToken?: string
}

/**
 * Lists the files and folders directly inside a folder, one page at a time. Loads the first page again if the
 * `StorageReference` changes. `pending` and `error` describe the latest request. Promises resolve to `null` when a
 * request fails.
 *
 * @param storageRef - StorageReference of the folder
 * @param options - optional page size
 */
export function useStorageList(
  storageRef: MaybeRefOrGetter<_Nullable<StorageReference>>,
  { maxResults }: UseStorageListOptions = {}
) {
  let folder = toValue(storageRef)
  const firebaseApp = useFirebaseApp()
  const getScope = createReadScopeResolver(firebaseApp)

  const items = shallowRef<StorageReference[]>([])
  const prefixes = shallowRef<StorageReference[]>([])
  const nextPageToken = shallowRef<string>()
  const promise = shallowRef<Promise<StorageListPage | null>>(
    Promise.resolve(null)
  )
  const state = createRequestState()
  let disposed = false
  let isLoading = false
  let nextPage: Promise<StorageListPage | null> | undefined
  let read:
    | (ReturnType<typeof createStorageRead> & {
        key: string
        scope: ReturnType<typeof getScope>
        pending: boolean
      })
    | undefined

  function getListKey(source: StorageReference) {
    // Nuxt may give the installed app a request-specific name on the server.
    const name = source.storage.app.name
    const app = name === firebaseApp.name ? '' : JSON.stringify(name)
    return `l${maxResults ?? ''}${app} ${source.toString()}`
  }

  function folderKey() {
    return folder && getListKey(folder)
  }

  function show(page?: StorageListPage & { nextPageToken?: string }) {
    // A synchronous watcher of hasMore or prefixes can switch folders.
    const current = folderKey()
    nextPageToken.value = page?.nextPageToken
    if (disposed || folderKey() !== current) return
    prefixes.value = page?.prefixes ?? []
    if (disposed || folderKey() !== current) return
    items.value = page?.items ?? []
  }

  function releaseRead() {
    read?.remove()
    read?.cancel()
    read = undefined
  }

  function start(source: StorageReference, isPending: boolean, token?: string) {
    const isCurrent = () => !disposed && promise.value === request
    // Throws for an invalid page size before changing any state.
    const response = list(source, { maxResults, pageToken: token })
    const isFirstPage = !token
    const scope = getScope()
    const key = getListKey(source)
    const isNewFolder = folderKey() !== key
    // Keep an active SSR collector waiting for a replacement first page.
    if (
      isFirstPage &&
      !disposed &&
      (!read?.pending ||
        read.scope !== scope ||
        read.key !== key ||
        !read.remove('latest'))
    ) {
      releaseRead()
      read = {
        ...createStorageRead(source, key, firebaseApp, scope),
        key,
        scope,
        pending: true,
      }
    }
    const ownRead = isFirstPage ? read : undefined
    const requestRead =
      ownRead ?? createStorageRead(source, key, firebaseApp, scope, true)

    // A watcher can ask for the next page as soon as this one arrives.
    const settle = () => {
      isLoading = false
      if (ownRead) ownRead.pending = false
      if (!isFirstPage) nextPage = undefined
    }
    const request: Promise<StorageListPage | null> = response.then(
      (page) => {
        if (!isCurrent()) return null
        settle()
        ownRead?.finish(toState(page))
        show(
          isFirstPage
            ? page
            : {
                items: items.value.concat(page.items),
                prefixes: mergePrefixes(prefixes.value, page.prefixes),
                nextPageToken: page.nextPageToken,
              }
        )
        state.settle(isCurrent)
        return { items: page.items, prefixes: page.prefixes }
      },
      (error) => {
        if (!isCurrent()) return null
        settle()
        if (isAccessDenied(error)) {
          // Discard earlier SSR reads before a synchronous watcher can stop
          // this binding and restore them.
          const removed = requestRead.remove('denied')
          releaseRead()
          const target = getInitialValueTarget(source, key, firebaseApp, scope)
          if (target && removed !== false) {
            delete target.initialState[target.key]
          }
          show()
        } else {
          ownRead?.finish(null)
        }
        state.settle(isCurrent, error)
        return null
      }
    )
    folder = source
    isLoading = !disposed
    if (!isFirstPage) nextPage = request
    promise.value = request
    if (isNewFolder && folderKey() === key) show()
    state.start(isCurrent, isPending)
    return request
  }

  function load(isPending = true) {
    const source = toValue(storageRef)
    nextPage = undefined
    if (source) return start(source, isPending)
    folder = source
    isLoading = false
    releaseRead()
    const request = (promise.value = Promise.resolve(null))
    if (!folder) show()
    state.start(() => !disposed && promise.value === request, false)
    return request
  }

  function loadMore() {
    if (nextPage) return nextPage
    const loadNextPage = () =>
      folder && nextPageToken.value && !disposed
        ? start(folder, true, nextPageToken.value)
        : Promise.resolve(null)
    if (!isLoading) return loadNextPage()
    const running = promise.value
    // The first page can still change the token of the next one.
    const request = running.then((page) =>
      page && promise.value === running ? loadNextPage() : null
    )
    const release = () => {
      if (nextPage === request) nextPage = undefined
    }
    nextPage = request
    request.then(release, release)
    return request
  }

  const initialValue = getInitialValue(
    folder,
    folder ? getListKey(folder) : undefined,
    NO_INITIAL_VALUE,
    firebaseApp,
    folder ? getScope() : undefined
  )
  // A failed server read hydrates as null.
  const hasInitialValue = initialValue !== NO_INITIAL_VALUE && !!initialValue
  if (folder && hasInitialValue) {
    show(fromState(folder, initialValue as StorageListState))
  }

  // The server already rendered a hydrated page without a loading state.
  load(!hasInitialValue)
  if (isRef(storageRef) || typeof storageRef === 'function') {
    watch(storageRef, () => load())
  }

  if (getCurrentScope()) {
    onScopeDispose(() => {
      disposed = true
      releaseRead()
      state.pending.value = false
    })
  }
  if (getCurrentInstance()) {
    onServerPrefetch(() => promise.value)
  }

  return {
    items,
    prefixes,
    hasMore: computed(() => !!nextPageToken.value),
    pending: state.pending,
    error: state.error,
    loadMore,
    refresh: () => load(),
    promise,
  }
}

function isAccessDenied(error: unknown) {
  return (
    !!error &&
    typeof error === 'object' &&
    'code' in error &&
    (error.code === 'storage/unauthorized' ||
      error.code === 'storage/unauthenticated')
  )
}

// The Storage emulator repeats every folder on each page.
function mergePrefixes(loaded: StorageReference[], added: StorageReference[]) {
  const paths = new Set(loaded.map((prefix) => prefix.fullPath))
  return loaded.concat(added.filter((prefix) => !paths.has(prefix.fullPath)))
}

function toState({
  items,
  prefixes,
  nextPageToken,
}: ListResult): StorageListState {
  return {
    items: items.map((item) => item.fullPath),
    prefixes: prefixes.map((prefix) => prefix.fullPath),
    // devalue and JSON both omit the key when it is absent.
    ...(nextPageToken && { nextPageToken }),
  }
}

function fromState(folder: StorageReference, state: StorageListState) {
  // Child references drop empty segments. A URL keeps them and loses only one
  // trailing slash, which can be part of a name.
  const toRef = (path: string) =>
    createStorageRef(folder.storage, `gs://${folder.bucket}/${path}/`)
  return {
    items: state.items.map(toRef),
    prefixes: state.prefixes.map(toRef),
    nextPageToken: state.nextPageToken,
  }
}
