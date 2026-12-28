import type { FirebaseApp } from 'firebase/app'
import type { DatabaseReference, Query } from 'firebase/database'
import {
  ref,
  toRaw,
  shallowRef,
  ShallowRef,
  getCurrentScope,
  Ref,
  isRef,
  watch,
  onScopeDispose,
  getCurrentInstance,
  onServerPrefetch,
} from 'vue-demi'
import { useFirebaseApp, _getCurrentVueApp } from '../app'
import {
  _Nullable,
  MaybeRefOrGetter,
  toValue,
  UnbindWithReset,
  checkWrittenTarget,
  isDatabaseReference,
  useIsSSR,
  noop,
  ResetOption,
} from '../shared'
import { getInitialValue, getInitialValueTarget } from '../ssr/initialState'
import { createReadScopeResolver } from '../ssr/scope'
import { addPendingPromise, denyLiveRead, getReadStates } from '../ssr/plugin'
import {
  bindAsArray,
  bindAsObject,
  globalDatabaseOptions,
  _DatabaseRefOptions,
} from './bind'
import { _RefDatabase } from './utils'

/**
 * Options when calling `useDatabaseList()` and `useDatabaseObject()`.
 */
export interface UseDatabaseRefOptions<DataT = unknown>
  extends _DatabaseRefOptions<DataT> {}

// get() rejects with the server's message only, without the code that
// cancelled listeners have.
function isAccessDenied(error: unknown): error is Error {
  return (
    error instanceof Error &&
    (('code' in error && error.code === 'PERMISSION_DENIED') ||
      /^permission[ _]denied\b/i.test(error.message))
  )
}

export function _useDatabaseRef(
  reference: MaybeRefOrGetter<_Nullable<DatabaseReference | Query>>,
  localOptions: UseDatabaseRefOptions = {},
  isList = false,
  firebaseApp: FirebaseApp = useFirebaseApp(),
  vueApp = _getCurrentVueApp()
): _RefDatabase<unknown> {
  let unbind: UnbindWithReset = noop
  const options = Object.assign({}, globalDatabaseOptions, localOptions)
  const initialSourceValue = toValue(reference)
  const data = options.target || ref<unknown | null>()

  // dev only warning
  if (process.env.NODE_ENV !== 'production') {
    // is the target a ref that has already been passed to useDocument() and therefore can't be extended anymore
    if (
      options.target &&
      checkWrittenTarget(data, 'useDatabaseObject()/useDatabaseList()')
    ) {
      return data as _RefDatabase<unknown>
    }
  }

  // During SSR, we should only get data once
  const isSSR = useIsSSR(vueApp)
  const getScope = createReadScopeResolver(firebaseApp, vueApp)
  if (isSSR) {
    options.once = true
  }

  // set the initial value from SSR even if the ref comes from outside
  const initialValue = getInitialValue(
    initialSourceValue,
    options.ssrKey,
    data.value,
    firebaseApp,
    initialSourceValue ? getScope() : undefined
  )
  data.value = initialValue

  const hasInitialValue = isList
    ? ((initialValue || []) as unknown[]).length > 0
    : initialValue !== undefined

  // if no initial value is found (ssr), we should set pending to true
  let shouldStartAsPending = !hasInitialValue

  const error = ref<Error>()
  const pending = ref(false)
  // force the type since its value is set right after and undefined isn't possible
  const promise = shallowRef() as ShallowRef<Promise<unknown | null>>
  const hasCurrentScope = getCurrentScope()
  let removePendingPromise: ReturnType<typeof addPendingPromise> = noop

  function bindDatabaseRef() {
    const referenceValue = toValue(reference)
    const scope = referenceValue ? getScope() : undefined
    const states = scope && getReadStates(scope)
    const register = options.once || !promise.value
    if (options.once) removePendingPromise()
    error.value = undefined

    const newPromise = new Promise<unknown | null>((resolve, reject) => {
      unbind(options.reset)
      if (!referenceValue) {
        unbind = noop
        // resolve to avoid an ever pending promise
        return resolve(null)
      }

      pending.value = shouldStartAsPending
      // the very first time we bind, if we hydrated the value, we don't set loading to true
      // this way we ensure, all subsequent calls to bindDatabaseRef will set pending to true
      shouldStartAsPending = true

      let active = true
      let established = false
      function onReady(value: unknown) {
        established = !options.once
        resolve(value)
      }
      // A live subscription can lose access after the initial promise resolved.
      function onError(reason: unknown) {
        reject(reason)
        if (!active || !isAccessDenied(reason)) return
        // Clearing reactive state can synchronously stop this binding, which
        // would restore an earlier read. Discard those first.
        const target = getInitialValueTarget(
          referenceValue,
          options.ssrKey,
          firebaseApp,
          scope
        )
        // A surviving subscription can lose access in the new account.
        // An unfinished first read still belongs to the account that started it.
        const sameAccount = scope && states === getReadStates(scope)
        if (target && (sameAccount || established)) {
          if (register && sameAccount) removePendingPromise('denied')
          else denyLiveRead(target.id, firebaseApp, scope, sameAccount)
          delete target.initialState[target.key]
        }
        data.value = isList ? [] : null
        error.value = reason
        // A synchronous cancellation can run before the SDK returns its unsubscribe handle.
        queueMicrotask(() => {
          if (active) {
            unbind(false)
            unbind = noop
          }
        })
      }
      const unsubscribe = Array.isArray(data.value)
        ? bindAsArray(
            data as Ref<any>,
            referenceValue,
            onReady,
            onError,
            options
          )
        : bindAsObject(data, referenceValue, onReady, onError, options)
      unbind = (reset) => {
        active = false
        unsubscribe(reset)
        // Release callers awaiting the old promise without publishing stale data.
        if (options.once) resolve(isList ? [] : null)
      }
    })
      .catch((reason) => {
        if (promise.value === newPromise) {
          error.value = reason
        }
        throw reason // propagate the error
      })
      .finally(() => {
        // ensure the current promise is still valid
        if (promise.value === newPromise) {
          pending.value = false
        }
      })

    if (register && referenceValue) {
      removePendingPromise = addPendingPromise(
        newPromise,
        referenceValue,
        options.ssrKey,
        firebaseApp,
        scope,
        process.env.NODE_ENV !== 'production' && isSSR
          ? (other) =>
              isDatabaseReference(other) &&
              toRaw(referenceValue).isEqual(toRaw(other))
          : undefined
      )
    }

    // we set the promise here to ensure that pending is set right after if the user awaits the promise
    promise.value = newPromise
  }

  let stopWatcher = noop
  if (isRef(reference) || typeof reference === 'function') {
    stopWatcher = watch(reference, bindDatabaseRef)
  }
  bindDatabaseRef()

  if (hasCurrentScope) {
    onScopeDispose(stop)

    // wait for the promise on SSR
    if (getCurrentInstance()) {
      onServerPrefetch(() => promise.value)
    }
  }

  function stop(reset: ResetOption = options.reset) {
    stopWatcher()
    removePendingPromise()
    unbind(reset)
  }

  return Object.defineProperties(data as _RefDatabase<unknown>, {
    // allow destructuring without interfering with the ref itself
    data: { get: () => data },
    error: { get: () => error },
    pending: { get: () => pending },
    promise: { get: () => promise },
    stop: { get: () => stop },
  })
}
