import type {
  Query,
  CollectionReference,
  DocumentData,
  DocumentReference,
} from 'firebase/firestore'
import {
  App,
  ComponentPublicInstance,
  effectScope,
  toRef,
  isVue3,
} from 'vue-demi'
import { createOptionsInstaller } from '../optionsApi'
import { FirestoreRefOptions } from './bind'
import { _useFirestoreRef } from './useFirestoreRef'
import {
  isDocumentRef,
  ResetOption,
  UnbindWithReset,
  _FirestoreDataSource,
} from '../shared'
import { FirebaseApp } from 'firebase/app'
import { getGlobalScope } from '../globals'
import { useFirebaseApp } from '../app'
import { firestoreUnbinds, internalUnbind } from './unbind'

// TODO: this should be an entry point to generate the corresponding .d.ts file that only gets included if the plugin is imported

export type VueFirestoreObject = Record<string, _FirestoreDataSource>
export type FirestoreOption = VueFirestoreObject | (() => VueFirestoreObject)

/**
 * Options for the Firebase Database Plugin that enables the Options API such as `$firestoreBind` and
 * `$firestoreUnbind`.
 */
export interface FirestorePluginOptions extends FirestoreRefOptions {
  /**
   * @deprecated: was largely unused and not very useful. Please open an issue with use cases if you need this.
   */
  bindName?: string

  /**
   * @deprecated: was largely unused and not very useful. Please open an issue with use cases if you need this.
   */
  unbindName?: string
}

const install = createOptionsInstaller()
const firestorePluginDefaults: Readonly<
  Required<Omit<FirestorePluginOptions, keyof FirestoreRefOptions>>
> = {
  bindName: '$firestoreBind',
  unbindName: '$firestoreUnbind',
}

/**
 * Install this plugin to add `$firestoreBind` and `$firestoreUnbind` functions. Note this plugin is not necessary if
 * you exclusively use the Composition API (`useDocument()` and `useCollection()`).
 * @deprecated Use `VueFire` and `VueFireFirestoreOptionsAPI` with the `modules` option instead.b
 *
 * @param app
 * @param pluginOptions
 */
export const firestorePlugin = function firestorePlugin(
  app: App,
  pluginOptions?: FirestorePluginOptions,
  firebaseApp?: FirebaseApp
) {
  // const strategies = app.config.optionMergeStrategies
  // TODO: implement
  // strategies.firestore =

  const globalOptions = Object.assign(
    {},
    firestorePluginDefaults,
    pluginOptions
  )
  const { bindName, unbindName } = globalOptions

  const GlobalTarget = isVue3
    ? app.config.globalProperties
    : (app as any).prototype || Object.create(null)

  GlobalTarget[unbindName] = function firestoreUnbind(
    key: string,
    reset?: FirestoreRefOptions['reset']
  ) {
    delete this.$firestoreRefs[key]
    internalUnbind(key, firestoreUnbinds.get(this), reset)
  }

  GlobalTarget[bindName] = function firestoreBind(
    this: ComponentPublicInstance,
    key: string,
    docOrCollectionRef: _FirestoreDataSource,
    userOptions?: FirestoreRefOptions
  ) {
    const options = Object.assign({}, globalOptions, userOptions)
    const target = toRef(this.$data as any, key)
    if (!firestoreUnbinds.has(this)) {
      firestoreUnbinds.set(this, {})
    }
    const unbinds = firestoreUnbinds.get(this)!

    if (unbinds[key]) {
      unbinds[key](options.reset)
    }

    const owner = firebaseApp || useFirebaseApp()
    const scope = getGlobalScope(owner, app).run(() => effectScope())!
    // Standalone plugins may have only a Firebase-scoped hydration store.
    const vueApp = firebaseApp ? app : undefined
    const bind = () =>
      scope.run(() =>
        _useFirestoreRef(
          docOrCollectionRef,
          { target, ...options },
          firebaseApp,
          vueApp,
          () => unbinds[key] === unbind
        )
      )!
    // Clearing a denied target can synchronously unbind or replace this key.
    // Expose the scope before the first write, and never overwrite a successor.
    let stop: UnbindWithReset | undefined
    let earlyUnbind: { reset?: ResetOption } | undefined
    const unbind: UnbindWithReset = (reset) => {
      if (!stop) {
        // Keep this marker until setup finishes. If a successor binds and
        // stops in the meantime, the now empty slot belongs to neither.
        earlyUnbind ??= { reset }
        unbinds[key] = unbind
        return
      }
      stop(reset)
      scope.stop()
    }
    unbinds[key] = unbind
    try {
      const binding = app.runWithContext ? app.runWithContext(bind) : bind()
      stop = binding.stop
      if (earlyUnbind) {
        const reset = earlyUnbind.reset ?? options.reset
        if (unbinds[key] === unbind && typeof reset === 'function') {
          unbind(false)
          // User code can bind another source and even stop it again.
          const value = reset()
          if (unbinds[key] === unbind) binding.value = value
        } else {
          unbind(unbinds[key] === unbind ? reset : false)
        }
        if (unbinds[key] === unbind) delete unbinds[key]
      } else if (unbinds[key] === unbind) {
        // @ts-expect-error: we are allowed to write it
        this.$firestoreRefs[key] = docOrCollectionRef
      }
      return binding.promise.value
    } catch (error) {
      if (unbinds[key] === unbind) delete unbinds[key]
      scope.stop()
      throw error
    }
  }

  install(app, GlobalTarget, {
    beforeCreate(this: ComponentPublicInstance) {
      this.$firestoreRefs = Object.create(null)
    },
    created(this: ComponentPublicInstance) {
      const { firestore } = this.$options
      const refs =
        typeof firestore === 'function' ? firestore.call(this) : firestore
      if (!refs) return
      for (const key in refs) {
        const source = refs[key]
        // Resolve the two public overloads without widening their return types.
        if (isDocumentRef<unknown>(source)) {
          this[bindName as '$firestoreBind'](key, source, globalOptions)
        } else {
          this[bindName as '$firestoreBind'](key, source, globalOptions)
        }
      }
    },

    beforeUnmount(this: ComponentPublicInstance) {
      const unbinds = firestoreUnbinds.get(this)
      if (unbinds) {
        for (const subKey in unbinds) {
          unbinds[subKey]()
        }
      }
      // @ts-expect-error: cannot be really null but we want to remove it to avoid memory leaks
      this.$firestoreRefs = null
    },
  })
}

/**
 * VueFire Firestore Module to be added to the `VueFire` Vue plugin options.
 *
 * @example
 *
 * ```ts
 * import { createApp } from 'vue'
 * import { VueFire, VueFireFirestoreOptionsAPI } from 'vuefire'
 *
 * const app = createApp(App)
 * app.use(VueFire, {
 *   modules: [VueFireFirestoreOptionsAPI()],
 * })
 * ```
 */
export function VueFireFirestoreOptionsAPI(
  pluginOptions?: FirestorePluginOptions
) {
  return (firebaseApp: FirebaseApp, app: App) => {
    return firestorePlugin(app, pluginOptions, firebaseApp)
  }
}

declare module 'vue' {
  export interface ComponentCustomProperties {
    /**
     * Binds a reference
     *
     * @param name
     * @param reference
     * @param options
     */
    $firestoreBind<T = DocumentData>(
      name: string,
      reference: Query<T> | CollectionReference<T>,
      options?: FirestoreRefOptions
    ): Promise<T[]>

    $firestoreBind<T = DocumentData>(
      name: string,
      reference: DocumentReference<T>,
      options?: FirestoreRefOptions
    ): Promise<T>

    /**
     * Unbinds a bound reference
     */
    $firestoreUnbind: (name: string, reset?: ResetOption) => void

    /**
     * Bound firestore references
     */
    $firestoreRefs: Readonly<
      Record<string, DocumentReference<unknown> | CollectionReference<unknown>>
    >
    // _firestoreSources: Readonly<
    //   Record<string, CollectionReference | Query | DocumentReference>
    // >
    /**
     * Existing unbind functions that get automatically called when the component is unmounted
     * @internal
     */
    // _firestoreUnbinds: Readonly<
    //   Record<string, UnbindWithReset>
    // >
  }

  export interface ComponentCustomOptions {
    /**
     * Calls `$firestoreBind` before mounting the component
     */
    firestore?: FirestoreOption
  }
}
