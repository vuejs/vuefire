import type { FirebaseApp } from 'firebase/app'
import {
  type Dependencies as AuthDependencies,
  initializeAuth,
  type User,
  browserPopupRedirectResolver,
  browserLocalPersistence,
  browserSessionPersistence,
  indexedDBLocalPersistence,
  Auth,
} from 'firebase/auth'
import { type App, inject } from 'vue-demi'
import { getGlobalScope } from '../globals'
import { isClient, _Nullable } from '../shared'
import { clearInitialState } from '../ssr/plugin'
import { discardInitialPayload } from '../ssr/initialState'
import { assertTenantId, userForTenant } from './tenant'
import {
  authFirebaseAppMap,
  authUserMap,
  configureAuthTenant,
  createAuthUserRef,
  setupOnAuthStateChanged,
} from './user'
import { type VueFireModule } from '..'

export {
  useCurrentUser,
  useIsCurrentUserLoaded,
  getCurrentUser,
  updateCurrentUserProfile,
  updateCurrentUserEmail,
} from './user'

/**
 * Options for VueFire Auth module.
 */
export interface VueFireAuthOptions {
  /** Fixed Identity Platform tenant for this Auth instance. */
  tenantId?: string

  /**
   * Initial value of the user. Used during SSR.
   */
  initialUser?: _Nullable<User>

  /**
   * Options to pass to `initializeAuth()`.
   */
  dependencies: AuthDependencies
}

/** Select a fixed tenant while keeping the default Auth dependencies. */
export interface VueFireAuthTenantOptions {
  tenantId: string
  initialUser?: _Nullable<User>
  /** A Firebase User also has a tenantId, but always has a uid. */
  uid?: never
}

/**
 * Options for VueFire Auth module when passing the auth instance directly.
 */
export interface VueFireAuthOptionsFromAuth
  extends Pick<VueFireAuthOptions, 'initialUser'> {
  /**
   * Auth instance to use.
   */
  auth: Auth
}

/**
 * VueFire Auth Module to be added to the `VueFire` Vue plugin options. This calls the `VueFireAuthWithDependencies()`
 * with **all** the dependencies, increasing bundle size. Consider using `VueFireAuthWithDependencies()` instead to
 * better control the bundle size.
 *
 * @see https://firebase.google.com/docs/auth/web/custom-dependencies
 *
 * @example
 *
 *```ts
 *import { createApp } from 'vue'
 *import { VueFire, VueFireAuth } from 'vuefire'
 *
 *const app = createApp(App)
 *app.use(VueFire, {
 *  modules: [VueFireAuth()],
 *})
 *```
 *
 * @param userOrOptions - initial user for SSR or options for a fixed tenant
 */
export function VueFireAuth(
  userOrOptions?: _Nullable<User> | VueFireAuthTenantOptions
): VueFireModule {
  const options =
    userOrOptions == null || userOrOptions.uid !== undefined
      ? { initialUser: userOrOptions }
      : {
          tenantId: userOrOptions.tenantId ?? '',
          initialUser: userOrOptions.initialUser,
        }
  return VueFireAuthWithDependencies({
    ...options,
    dependencies: {
      // The Node SDK exports an unsupported-operation error instead of a resolver class.
      ...(typeof browserPopupRedirectResolver === 'function'
        ? { popupRedirectResolver: browserPopupRedirectResolver }
        : {}),
      persistence: [
        indexedDBLocalPersistence,
        browserLocalPersistence,
        browserSessionPersistence,
      ],
    },
  })
}

/**
 * Key to be used to inject the auth instance into components. It allows avoiding to call `getAuth()`, which isn't tree
 * shakable.
 * @internal
 */
export const _VueFireAuthKey = Symbol('VueFireAuth')

/**
 * VueFire Auth Module to be added to the `VueFire` Vue plugin options. It accepts an auth instance rather than the
 * dependencies. It allows manually calling emulators and other advanced use cases. Prefer using
 * `VueFireAuthWithDependencies()` and `VueFireAuth()` for most use cases.
 *
 * @param options - auth instance and initial user
 */
export function VueFireAuthOptionsFromAuth({
  auth,
  initialUser,
}: VueFireAuthOptionsFromAuth): VueFireModule {
  return (firebaseApp: FirebaseApp, app: App) => {
    const [user, _auth] = _VueFireAuthInit(
      firebaseApp,
      app,
      initialUser,
      undefined,
      auth
    )
    setupOnAuthStateChanged(user, _auth, app)
  }
}

/**
 * VueFire Auth Module to be added to the `VueFire` Vue plugin options. It accepts dependencies to pass to
 * `initializeAuth()` to better control the bundle size.
 *
 * @param options - user and options to pass to `initializeAuth()`.
 */
export function VueFireAuthWithDependencies({
  dependencies,
  initialUser,
  tenantId,
}: VueFireAuthOptions): VueFireModule {
  if (tenantId !== undefined) assertTenantId(tenantId)
  return (firebaseApp: FirebaseApp, app: App) => {
    const [user, auth] = _VueFireAuthInit(
      firebaseApp,
      app,
      initialUser,
      dependencies,
      undefined,
      tenantId
    )
    setupOnAuthStateChanged(user, auth, app, tenantId)
  }
}

/**
 * initializes auth for both the server and client.
 * @internal
 */
export function _VueFireAuthInit(
  firebaseApp: FirebaseApp,
  app: App,
  initialUser: _Nullable<User>,
  dependencies?: AuthDependencies,
  auth = initializeAuth(firebaseApp, dependencies),
  tenantId?: string
) {
  const acceptedUser = userForTenant(initialUser, tenantId)
  const user = getGlobalScope(firebaseApp, app).run(() => {
    configureAuthTenant(firebaseApp, auth, tenantId)
    return createAuthUserRef(auth, acceptedUser)
  })!
  if (isClient && acceptedUser !== initialUser) {
    discardInitialPayload(app)
    clearInitialState(app)
    clearInitialState(firebaseApp)
  }
  authUserMap.set(app, user)
  authFirebaseAppMap.set(app, firebaseApp)
  if (isClient) {
    authUserMap.set(firebaseApp, user)
  }
  app.provide(_VueFireAuthKey, auth)

  return [user, auth] as const
}

/**
 * Retrieves the Firebase Auth instance. **Returns `null` on the server**. When using this function on the client in
 * TypeScript, you can force the type with `useFirebaseAuth()!`.
 *
 * @returns the Auth instance
 */
export function useFirebaseAuth(): Auth | null
/**
 * Retrieves the Firebase Auth instance. **Returns `null` on the server**. When using this function on the client in
 * TypeScript, you can force the type with `useFirebaseAuth()!`.
 *
 * @deprecated - the name parameter is removed to enable tree shaking. If you have multiple applications, you **must**
 * use "getAuth(firebaseApp)" or "getAuth(useFirebaseApp(name))" instead.`
 *
 * @param name - name of the application
 * @returns the Auth instance
 */
export function useFirebaseAuth(name?: string) {
  if (process.env.NODE_ENV !== 'production' && name != null) {
    console.warn(
      `[VueFire] useFirebaseAuth() no longer accepts a name parameter to enable tree shaking. If you have multiple applications, you must use "getAuth(firebaseApp)" or "getAuth(useFirebaseApp(name))" instead.`
    )
  }
  return isClient ? inject(_VueFireAuthKey) : null
}
