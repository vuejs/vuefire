/**
 * @module vuefire
 */
import type { FirebaseApp } from 'firebase/app'
import type { App } from 'vue-demi'
import {
  type _AppContextResolver,
  _FirebaseAppInjectionKey,
  _setAppContextResolver,
  _VueAppInjectionKey,
} from './app'
import { _stopGlobalScope } from './globals'
import { registerSSRApp } from './ssr/scope'

/**
 * Database
 */
export {
  useList,
  useObject,
  useDatabase,
  useDatabaseList,
  useDatabaseObject,
  globalDatabaseOptions,
} from './database'
export type {
  UseListOptions,
  UseObjectOptions,
  UseDatabaseRefOptions,
} from './database'
export { createRecordFromDatabaseSnapshot as databaseDefaultSerializer } from './database/utils'
export type {
  DatabaseSnapshotSerializer,
  _RefDatabase,
  VueDatabaseDocumentData,
  VueDatabaseQueryData,
} from './database/utils'

/**
 * Firestore
 */
export {
  useCollection,
  useCollectionMap,
  useDocument,
  useFirestore,
} from './firestore'
export { _VueFireFirestore } from './firestore/context'
export { firestoreOptionsDefaults as globalFirestoreOptions } from './firestore/bind'
export {
  firestoreDefaultConverter,
  devalueCustomParsers,
  devalueCustomStringifiers,
} from './firestore/utils'
export type {
  UseCollectionOptions,
  UseCollectionMapOptions,
  UseDocumentOptions,
  UseFirestoreOptions,
  _RefFirestore,
  VueFirestoreDocumentData,
  VueFirestoreQueryData,
  VueFirestoreQueryMap,
} from './firestore'

/**
 * Database Options API
 */
export {
  // TODO: remove in next major
  databasePlugin,
  // To ease migration
  databasePlugin as rtdbPlugin,
  VueFireDatabaseOptionsAPI,
} from './database/optionsApi'
export type {
  DatabasePluginOptions,
  VueFirebaseObject,
  FirebaseOption,
} from './database/optionsApi'

/**
 * Firestore Options API
 */
export {
  firestorePlugin,
  VueFireFirestoreOptionsAPI,
} from './firestore/optionsApi'
export type {
  FirestorePluginOptions,
  VueFirestoreObject,
  FirestoreOption,
} from './firestore/optionsApi'

/**
 * App
 */
export { useFirebaseApp } from './app'
export type {
  MaybeRefOrGetter,
  ResetOption,
  _DataSourceOptions,
  _FirestoreDataSource,
  _Nullable,
  _RefWithState,
  _Simplify,
} from './shared'

/**
 * Auth
 */
export {
  useCurrentUser,
  useIsCurrentUserLoaded,
  type VueFireAuthOptions,
  type VueFireAuthTenantOptions,
  VueFireAuth,
  VueFireAuthWithDependencies,
  VueFireAuthOptionsFromAuth,
  _VueFireAuthInit,
  useFirebaseAuth,
  _VueFireAuthKey,
  getCurrentUser,
  updateCurrentUserProfile,
} from './auth'

/**
 * SSR
 */
export { usePendingPromises } from './ssr/plugin'
export { useSSRInitialState } from './ssr/initialState'

/**
 * App Check
 */
export { VueFireAppCheck, useAppCheckToken, useAppCheck } from './app-check'
export type { VueFireAppCheckOptions } from './app-check'

/**
 * Storage
 */
export {
  useFirebaseStorage,
  useStorageFile,
  useStorageFileUrl,
  useStorageFileMetadata,
  useStorageList,
  // deprecated apis
  useStorage,
  useStorageObject,
  useStorageUrl,
  useStorageMetadata,
} from './storage'
export type { StorageListPage, UseStorageListOptions } from './storage'

/**
 * Options for VueFire Vue plugin.
 */
export interface VueFireOptions {
  /**
   * The firebase app used by VueFire and associated with the different modules.
   */
  firebaseApp: FirebaseApp

  /**
   * Array of VueFire modules that should be added to the application. e.g. `[VueFireAuth, VueFireDatabase]`. Remember
   * to import them from `vuefire`.
   */
  modules?: VueFireModule[]

  /** @internal Framework lookup shared by all installations. Never capture a request. */
  _getAppContext?: _AppContextResolver
}

/**
 * A VueFire module that can be passed to the VueFire Vue plugin in the `modules` option.
 */
export interface VueFireModule {
  (firebaseApp: FirebaseApp, app: App): void
}

// On Vue 2, vue-demi delegates app.use() to Vue.use(). Its plugin signature
// takes the Vue constructor and optional options. Vue 3 has no constructor.
type Vue2Constructor = Extract<
  typeof import('vue-demi').Vue,
  new (...args: any[]) => unknown
>

export function VueFire(app: Vue2Constructor, options?: VueFireOptions): void
/** VueFire Vue plugin. */
export function VueFire(app: App, options: VueFireOptions): void
export function VueFire(app: App, options?: VueFireOptions) {
  if (!options) throw new TypeError('[VueFire] Missing plugin options.')
  const { firebaseApp, modules = [] } = options
  app.provide(_FirebaseAppInjectionKey, firebaseApp)
  app.provide(_VueAppInjectionKey, app)
  const registration = registerSSRApp(firebaseApp, app)
  const restoreContext =
    options._getAppContext && _setAppContextResolver(options._getAppContext)

  try {
    for (const firebaseModule of modules) {
      // Vue 2 requires calling modules directly instead of using app.use().
      firebaseModule(firebaseApp, app)
    }
  } catch (error) {
    // An app that failed to install may never mount or unmount.
    restoreContext?.()
    registration.rollback()
    _stopGlobalScope(app)
    throw error
  }
  registration.commit()
}
