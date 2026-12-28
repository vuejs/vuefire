import type { FirebaseApp } from 'firebase/app'
import { queryEqual, refEqual } from 'firebase/firestore'
import type {
  Query,
  DocumentReference,
  CollectionReference,
  FirestoreError,
  DocumentData,
  FirestoreDataConverter,
} from 'firebase/firestore'
import {
  reactive,
  ref,
  toRaw,
  shallowRef,
  ShallowRef,
  getCurrentScope,
  isRef,
  watch,
  getCurrentInstance,
  onServerPrefetch,
  onScopeDispose,
} from 'vue-demi'
import { useFirebaseApp, _getCurrentVueApp } from '../app'
import {
  _Nullable,
  MaybeRefOrGetter,
  toValue,
  UnbindWithReset,
  noop,
  checkWrittenTarget,
  useIsSSR,
  isDocumentRef,
  isCollectionRef,
  isFirestoreQuery,
  ResetOption,
  OperationsType,
  walkSet,
  _RefWithState,
  _Simplify,
} from '../shared'
import { getInitialValue, getInitialValueTarget } from '../ssr/initialState'
import { createReadScopeResolver } from '../ssr/scope'
import {
  addPendingPromise,
  denyLiveRead,
  getReadStates,
  type FirestoreLiveRead,
} from '../ssr/plugin'
import { pendingConfirmation } from './denied'
import { firestoreDefaultConverter } from './utils'
import {
  bindCollection,
  bindDocument,
  firestoreOptionsDefaults,
  isAccessDenied,
  FirestoreRefOptions,
  _FirestoreRefOptionsWithDefaults,
} from './bind'

export interface _UseFirestoreRefOptions<TData = unknown>
  extends FirestoreRefOptions<TData> {
  /**
   * @deprecated: use `.withConverter()` instead
   */
  converter?: FirestoreDataConverter<unknown>
}

const NO_INITIAL_VALUE = Symbol()

/**
 * Internal version of `useDocument()`, `useCollection()` and `useCollectionMap()`.
 *
 * @internal
 */
export function _useFirestoreRef(
  docOrCollectionRef: MaybeRefOrGetter<
    _Nullable<
      DocumentReference<unknown> | Query<unknown> | CollectionReference<unknown>
    >
  >,
  localOptions?: _UseFirestoreRefOptions &
    Pick<_FirestoreRefOptionsWithDefaults, 'toMap'>,
  firebaseApp: FirebaseApp = useFirebaseApp(),
  vueApp = _getCurrentVueApp()
): _RefFirestore<unknown> {
  let unbind: UnbindWithReset = noop
  let stopped = false
  const options = Object.assign({}, firestoreOptionsDefaults, localOptions)
  const initialSourceValue = toValue(docOrCollectionRef)
  const { toMap } = options
  const data = options.target || ref<unknown | null>()

  // dev only warning
  if (process.env.NODE_ENV !== 'production') {
    // is the target a ref that has already been passed to useDocument() and therefore can't be extended anymore
    if (
      options.target &&
      checkWrittenTarget(data, 'useDocument()/useCollection()')
    ) {
      return data as _RefFirestore<unknown>
    }
  }

  const isSSR = useIsSSR(vueApp)
  const getScope = createReadScopeResolver(firebaseApp, vueApp)
  options.isSSR = isSSR
  if (isSSR) {
    options.once = true
  }

  // A map needs its own SSR entry: useCollection() stores an array under the
  // same path or key. Firestore paths cannot contain `//`.
  function getSSRKey(source: unknown) {
    if (!toMap) return options.ssrKey
    const key = options.ssrKey || (source as { path?: string } | null)?.path
    return key && `${key}//map`
  }

  // set the initial value from SSR even if the ref comes from outside
  const initialValue = getInitialValue(
    initialSourceValue,
    getSSRKey(initialSourceValue),
    NO_INITIAL_VALUE,
    firebaseApp,
    initialSourceValue ? getScope() : undefined
  )

  const hasInitialValue =
    initialValue !== NO_INITIAL_VALUE &&
    (isSSR || !initialSourceValue || !pendingConfirmation(initialSourceValue))
  if (hasInitialValue && toMap) {
    // Serialization can restore the prototype and drops non-enumerable IDs.
    const map: Record<string, unknown> = Object.create(null)
    const converter = toRaw(initialSourceValue)?.converter ?? options.converter
    for (const [id, row] of Object.entries(initialValue ?? {})) {
      if (row && typeof row === 'object') {
        const document =
          converter === firestoreDefaultConverter && !('id' in row)
            ? Object.defineProperty({ ...row }, 'id', { value: id })
            : row
        map[id] = reactive(document)
      } else {
        map[id] = row
      }
    }
    data.value = Object.preventExtensions(map)
  } else if (hasInitialValue) {
    data.value = initialValue
  }

  // if no initial value is found (ssr), we should set pending to true
  let shouldStartAsPending = !hasInitialValue

  const pending = ref(false)
  const error = ref<FirestoreError>()
  // force the type since its value is set right after and undefined isn't possible
  const promise = shallowRef() as ShallowRef<Promise<unknown | null>>
  const hasCurrentScope = getCurrentScope()
  let removePendingPromise: ReturnType<typeof addPendingPromise> = noop

  function bindFirestoreRef() {
    // Applying a converter to a proxy would retain the proxied Firestore instance.
    let docRefValue = toRaw(toValue(docOrCollectionRef))
    const scope = docRefValue ? getScope() : undefined
    const states = scope && getReadStates(scope)
    const register = options.once || !promise.value
    const liveRead: FirestoreLiveRead | undefined = options.once
      ? undefined
      : {}
    if (options.once) removePendingPromise()
    error.value = undefined

    const newPromise = new Promise<unknown | null>((resolve, reject) => {
      // stop the previous subscription
      unbind(options.reset)
      // skip if the ref is null or undefined
      // we still want to create the new promise
      if (!docRefValue) {
        unbind = noop
        pending.value = false
        return resolve(toMap ? toMap([], []) : null)
      }

      pending.value = shouldStartAsPending
      // the very first time we bind, if we hydrated the value, we don't set loading to true
      // this way we ensure, all subsequent calls to bindDatabaseRef will set pending to true
      shouldStartAsPending = true

      if (!docRefValue.converter) {
        docRefValue = docRefValue.withConverter(
          // @ts-expect-error: seems like a ts error
          options.converter as FirestoreDataConverter<T>
        )
      }

      let established = false
      function onReady(value: unknown) {
        established = !options.once
        resolve(value)
      }

      // A live subscription can lose access after the initial promise resolved.
      function onError(reason: FirestoreError) {
        reject(reason)
        if (isAccessDenied(reason)) {
          // Clearing reactive state can synchronously stop this binding, which
          // would restore an earlier read. Discard those first.
          const target = getInitialValueTarget(
            docRefValue,
            getSSRKey(docRefValue),
            firebaseApp,
            scope
          )
          // A root snapshot can establish the watch before its references load.
          const sameAccount = scope && states === getReadStates(scope)
          if (
            target &&
            (sameAccount || established || liveRead?.root === 'denied')
          ) {
            if (register && sameAccount) removePendingPromise('denied')
            else denyLiveRead(target.id, firebaseApp, scope, sameAccount)
            delete target.initialState[target.key]
          }
        }
        error.value = reason
      }

      const isDocument = isDocumentRef(docRefValue)
      const unsubscribe = (isDocument ? bindDocument : bindCollection)(
        // @ts-expect-error: cannot type with the ternary
        data,
        docRefValue,
        ops,
        onReady,
        onError,
        options,
        liveRead
      )
      unbind = (reset) => {
        unsubscribe(reset)
        // The SDK read continues, but its callbacks are now ignored. Release
        // callers awaiting the old promise without publishing stale data.
        if (options.once) {
          resolve(isDocument ? null : toMap ? toMap([], []) : [])
        } else if (stopped) {
          // Let a snapshot already publishing finish before settling a cancelled read.
          if (isDocument) return queueMicrotask(() => resolve(null))
          const value = reset === true ? data.value : toMap ? toMap([], []) : []
          queueMicrotask(() => resolve(value))
        }
      }
    })
      .catch((reason) => {
        if (promise.value === newPromise) {
          error.value = reason
        }
        return Promise.reject(reason) // propagate the error
      })
      .finally(() => {
        // ensure the current promise is still valid
        if (promise.value === newPromise) {
          pending.value = false
        }
      })

    const source = docRefValue
    if (register && source) {
      removePendingPromise = addPendingPromise(
        newPromise,
        source,
        getSSRKey(source),
        firebaseApp,
        scope,
        process.env.NODE_ENV !== 'production' && isSSR
          ? (other) =>
              source.type === 'document'
                ? isDocumentRef(other) && refEqual(source, other)
                : (isCollectionRef(other) || isFirestoreQuery(other)) &&
                  queryEqual(source, other)
          : undefined,
        toMap ? liveRead : undefined
      )
    }

    // A synchronous watcher can stop the binding as soon as it sees the promise.
    promise.value = newPromise
  }

  let stopWatcher = noop
  if (isRef(docOrCollectionRef) || typeof docOrCollectionRef === 'function') {
    stopWatcher = watch(docOrCollectionRef, bindFirestoreRef)
  }

  bindFirestoreRef()

  if (getCurrentInstance()) {
    // wait for the promise during SSR
    // TODO: configurable ssrKey: false to disable this
    onServerPrefetch(() => promise.value)
  }

  if (hasCurrentScope) {
    onScopeDispose(stop)
  }

  function stop(reset: ResetOption = options.reset) {
    stopWatcher()
    removePendingPromise()
    stopped = true
    unbind(reset)
    pending.value = false
  }

  // allow to destructure the returned value
  return Object.defineProperties(data as _RefFirestore<unknown>, {
    error: { get: () => error },
    data: { get: () => data },
    pending: { get: () => pending },
    promise: { get: () => promise },
    stop: { get: () => stop },
  })
}

export const ops: OperationsType = {
  set: (target, key, value) => walkSet(target, key, value),
  add: (array, index, data) => array.splice(index, 0, data),
  remove: (array, index) => array.splice(index, 1),
}

/**
 * Infers the type from a firestore reference. If it is not a reference, it returns the type as is.
 *
 * @internal
 */
export type _InferReferenceType<R> = R extends
  | CollectionReference<infer T>
  | Query<infer T>
  | DocumentReference<infer T>
  ? T
  : R

/**
 * Type used by default by the `firestoreDefaultConverter`.
 */
export type VueFirestoreDocumentData<T = DocumentData> =
  | null
  | (T & {
      /**
       * id of the document
       */
      readonly id: string
    })

export type VueFirestoreQueryData<T = DocumentData> = Array<
  _Simplify<NonNullable<VueFirestoreDocumentData<T>>>
>

/**
 * @internal
 */
export interface _RefFirestore<T> extends _RefWithState<T, FirestoreError> {}
