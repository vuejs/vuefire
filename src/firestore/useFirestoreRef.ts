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
import { addPendingPromise, denyLiveRead } from '../ssr/plugin'
import { hasDeniedReference, pendingConfirmation } from './denied'
import {
  bindCollection,
  bindDocument,
  firestoreOptionsDefaults,
  isAccessDenied,
  FirestoreRefOptions,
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
 * Internal version of `useDocument()` and `useCollection()`.
 *
 * @internal
 */
export function _useFirestoreRef(
  docOrCollectionRef: MaybeRefOrGetter<
    _Nullable<
      DocumentReference<unknown> | Query<unknown> | CollectionReference<unknown>
    >
  >,
  localOptions?: _UseFirestoreRefOptions,
  firebaseApp: FirebaseApp = useFirebaseApp(),
  vueApp = _getCurrentVueApp(),
  ownsTarget?: () => boolean
): _RefFirestore<unknown> {
  let unbind: UnbindWithReset = noop
  let stopped = false
  let stopReset: ResetOption | undefined
  const options = Object.assign({}, firestoreOptionsDefaults, localOptions)
  const initialSourceValue = toValue(docOrCollectionRef)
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
  options.isSSR = isSSR
  if (isSSR) {
    options.once = true
  }

  // set the initial value from SSR even if the ref comes from outside
  const initialValue = getInitialValue(
    initialSourceValue,
    options.ssrKey,
    NO_INITIAL_VALUE,
    firebaseApp,
    vueApp
  )

  const hasInitialValue =
    initialValue !== NO_INITIAL_VALUE &&
    (isSSR ||
      !initialSourceValue ||
      (!pendingConfirmation(initialSourceValue) &&
        !hasDeniedReference(initialValue)))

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
    const register = options.once || !promise.value
    // A hydrated binding can still be awaiting its first snapshot even
    // when pending is false. Unregister before settling the old read.
    removePendingPromise()
    error.value = undefined

    const newPromise = new Promise<unknown | null>((resolve, reject) => {
      // stop the previous subscription
      const previous = unbind
      unbind = noop
      previous(options.reset)
      // skip if the ref is null or undefined
      // we still want to create the new promise
      if (!docRefValue) {
        pending.value = false
        return resolve(null)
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

      // A live subscription can lose access after the initial promise resolved.
      function onError(reason: FirestoreError) {
        reject(reason)
        if (isAccessDenied(reason)) {
          // Clearing reactive state can synchronously stop this binding, which
          // would restore an earlier read. Discard those first.
          const target = getInitialValueTarget(
            docRefValue,
            options.ssrKey,
            firebaseApp,
            vueApp
          )
          if (target) {
            if (register) removePendingPromise('denied')
            else denyLiveRead(target.id, firebaseApp, vueApp)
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
        resolve,
        onError,
        options
      )
      unbind = (reset) => {
        unsubscribe(reset)
        // A synchronous watcher can stop a live listener while it publishes
        // the first snapshot. Let that snapshot win only if we kept its data.
        const cancel = () => resolve(isDocument ? null : [])
        if (options.once || reset) cancel()
        else queueMicrotask(cancel)
      }
      // Clearing a previously denied source can synchronously stop the
      // binding before the new unsubscribe function is available.
      if (stopped) unbind(stopReset)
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
    if (!stopped && register && source) {
      removePendingPromise = addPendingPromise(
        newPromise,
        source,
        options.ssrKey,
        firebaseApp,
        vueApp,
        process.env.NODE_ENV !== 'production' && isSSR
          ? (other) =>
              source.type === 'document'
                ? isDocumentRef(other) && refEqual(source, other)
                : (isCollectionRef(other) || isFirestoreQuery(other)) &&
                  queryEqual(source, other)
          : undefined
      )
    }

    // A synchronous watcher can stop the binding as soon as it sees the promise.
    promise.value = newPromise
  }

  let stopWatcher = noop
  if (isRef(docOrCollectionRef) || typeof docOrCollectionRef === 'function') {
    stopWatcher = watch(docOrCollectionRef, bindFirestoreRef)
  }

  if (hasCurrentScope) {
    onScopeDispose(stop)
  }

  if (hasInitialValue) data.value = initialValue
  // An Options API watcher can already have hydrated a replacement. In
  // particular, starting a wait:false collection would clear its rows.
  if (ownsTarget && !ownsTarget()) {
    stop(false)
    promise.value = Promise.resolve(
      isDocumentRef(initialSourceValue) ? null : []
    )
  } else {
    bindFirestoreRef()
  }

  if (getCurrentInstance()) {
    // wait for the promise during SSR
    // TODO: configurable ssrKey: false to disable this
    onServerPrefetch(() => promise.value)
  }

  function stop(reset: ResetOption = options.reset) {
    if (stopped) return
    stopped = true
    stopReset = reset
    stopWatcher()
    removePendingPromise()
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
