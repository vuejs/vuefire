import type { FirebaseApp } from 'firebase/app'
import {
  onIdTokenChanged,
  type User,
  updateEmail,
  updateProfile,
  reauthenticateWithCredential,
  type AuthCredential,
  type Auth,
} from 'firebase/auth'
import {
  type App,
  computed,
  customRef,
  onScopeDispose,
  reactive,
  ref,
  Ref,
  type ShallowRef,
  shallowRef,
  toRaw,
  triggerRef,
} from 'vue-demi'
import { useFirebaseApp, _getCurrentVueApp } from '../app'
import { getGlobalScope } from '../globals'
import { isClient, type _Nullable } from '../shared'
import { clearInitialState } from '../ssr/plugin'
import { discardInitialPayload } from '../ssr/initialState'
import { userForTenant } from './tenant'

/**
 * Maps an application to a user
 * @internal
 */
export const authUserMap = new WeakMap<
  App | FirebaseApp,
  Ref<_Nullable<User>>
>()

/**
 * Maps a Vue app instance to the FirebaseApp it was initialized with for auth.
 * @internal
 */
export const authFirebaseAppMap = new WeakMap<App, FirebaseApp>()

type AccountIdentity = Pick<User, 'uid' | 'tenantId'>

interface AuthListener {
  app: App
  hasInitialUser: boolean
  firebaseApp?: FirebaseApp
  user: Ref<_Nullable<User>>
  loaded: boolean
  account?: AccountIdentity
}

// Listeners of the mounted Vue apps that share a Firebase app, oldest first. Only filled on the client.
const authListeners = new WeakMap<FirebaseApp, AuthListener[]>()

// A supplied Auth can belong to a different Firebase app than the plugin.
const authBindings = new WeakMap<
  Auth,
  {
    tenantId?: string
    previousTenantId: string | null
    count: number
    account?: AccountIdentity
    listeners: Set<AuthListener>
    update: ShallowRef<undefined>
  }
>()
const stageUser = new WeakMap<
  Ref<_Nullable<User>>,
  (next: _Nullable<User>) => boolean
>()

export function configureAuthTenant(
  firebaseApp: FirebaseApp,
  auth: Auth,
  tenantId?: string
) {
  // Supplied Auth instances can come from reactive state.
  const key = toRaw(auth)
  const active = authBindings.get(key)
  if (
    (active && active.tenantId !== tenantId) ||
    (tenantId !== undefined &&
      auth.tenantId != null &&
      auth.tenantId !== tenantId)
  ) {
    // No listener will be installed to settle a guard started before setup.
    if (isClient && !authUserMap.has(firebaseApp)) clearInitialUser(firebaseApp)
    throw new Error(
      '[VueFire] Use a separate Firebase app for each Auth tenant.'
    )
  }
  const binding = active ?? {
    tenantId,
    previousTenantId: auth.tenantId,
    count: 0,
    account: accountIdentity(auth.currentUser),
    listeners: new Set<AuthListener>(),
    update: shallowRef(),
  }
  if (tenantId !== undefined && auth.tenantId !== tenantId) {
    auth.tenantId = tenantId
  }
  binding.count++
  authBindings.set(key, binding)
  onScopeDispose(() => {
    if (--binding.count > 0) return
    authBindings.delete(key)
    if (
      tenantId !== undefined &&
      binding.previousTenantId !== tenantId &&
      auth.tenantId === tenantId
    ) {
      auth.tenantId = binding.previousTenantId
    }
  })
}

export function createAuthUserRef(auth: Auth, initialUser: _Nullable<User>) {
  const binding = isClient && authBindings.get(toRaw(auth))
  if (!binding) return ref<_Nullable<User>>(initialUser)

  let update: ShallowRef<undefined> | undefined = binding.update
  let value = initialUser && reactive(initialUser)
  let notify!: () => void
  function stage(next: _Nullable<User>) {
    const reactiveUser = next && reactive(next)
    if (value === reactiveUser) return false
    value = reactiveUser
    return true
  }
  const user = customRef<_Nullable<User>>((track, trigger) => {
    notify = trigger
    return {
      get() {
        track()
        // All peer values are staged before notifying this shared dependency.
        void update?.value
        return value
      },
      set(next) {
        if (stage(next)) trigger()
      },
    }
  })
  stageUser.set(user, stage)
  onScopeDispose(() => {
    update = undefined
    stageUser.delete(user)
    notify()
  })
  return user
}

function _resolveAuthKey(
  name: string | undefined,
  app: App | undefined,
  hasKey: (vueApp: App) => boolean
): App | FirebaseApp {
  const vueApp = _getCurrentVueApp(app)
  if (vueApp) {
    const boundApp = authFirebaseAppMap.get(vueApp)
    if (!name || !boundApp || boundApp.name === name) {
      if (hasKey(vueApp) || !isClient) {
        return vueApp
      }
    }
  }
  if (!isClient) {
    throw new Error(
      '[VueFire] Cannot infer the Vue app for SSR. Pass the Vue app explicitly or use app.runWithContext().'
    )
  }
  return useFirebaseApp(name)
}

/**
 * Returns a reactive variable of the currently authenticated user in the firebase app. The ref is null if no user is
 * authenticated or when the user logs out. The ref is undefined until the user is initially loaded.
 * @param name - name of the application
 * @param app - optional Vue app instance to isolate auth state per request
 */
export function useCurrentUser(name?: string, app?: App) {
  const key = _resolveAuthKey(name, app, (vueApp) => authUserMap.has(vueApp))
  if (process.env.NODE_ENV !== 'production' && !authUserMap.has(key)) {
    throw new Error(
      `[VueFire] useCurrentUser() called before the VueFireAuth module was added to the VueFire plugin. This will fail in production.`
    )
  }
  return authUserMap.get(key)!
}

/**
 * Helper that returns a computed boolean that becomes `true` as soon as the current user is no longer `undefined`. Note
 * this doesn't ensure the user is logged in, only if the initial signing process has run.
 *
 * @param name - name of the application
 */
export function useIsCurrentUserLoaded(name?: string) {
  const currentUser = useCurrentUser(name)
  return computed(() => currentUser.value !== undefined)
}

/**
 * Updates the current user profile and updates the current user state. This function internally calls `updateProfile()`
 * from 'firebase/auth' and then updates the current user state.
 *
 * @param profile - the new profile information
 */
export function updateCurrentUserProfile(profile: {
  displayName?: _Nullable<string>
  photoURL?: _Nullable<string>
}): Promise<void> {
  return getCurrentUser().then((user) => {
    if (user) {
      return updateProfile(user, profile).then(() => user.reload())
    }
  })
}

/**
 * Updates the current user and synchronizes the current user state. This function internally calls `updateEmail()`
 *
 * @experimental
 *
 * @param newEmail - the new email address
 * @param credential -
 */
export async function updateCurrentUserEmail(
  newEmail: string,
  credential: AuthCredential
) {
  const user = await getCurrentUser()
  if (!user) return

  await reauthenticateWithCredential(user, credential)
  await updateEmail(user, newEmail)
}

// @internal
type _UserState =
  // state 1 waiting for the initial load: [Promise, resolveFn]
  | [Promise<_Nullable<User>>, (user: _Nullable<User>) => void]
  // state 2 loaded
  | Ref<_Nullable<User>>

/**
 * Map of user promises based on the firebase application. Used by `getCurrentUser()` to return a promise that resolves
 * the current user.
 * @internal
 */
export const initialUserMap = new WeakMap<App | FirebaseApp, _UserState>()

/**
 * Forcibly sets the initial user state. This is used by the server auth module to set the initial user state and make
 * `getCurrentUser()` work on the server during navigation and such.
 *
 * @internal
 *
 * @param key - the Vue or Firebase application
 * @param user - the user to set
 */
export function _setInitialUser(
  key: App | FirebaseApp,
  user: Ref<_Nullable<User>>
) {
  const pending = initialUserMap.get(key)
  initialUserMap.set(key, user)
  if (Array.isArray(pending)) pending[1](user.value)
}

function clearInitialUser(key: App | FirebaseApp) {
  const pending = initialUserMap.get(key)
  initialUserMap.delete(key)
  // The last listener can disappear before its first SDK notification.
  if (Array.isArray(pending)) pending[1](null)
}

/**
 * @internal
 * @param name - name of the application
 * @param app - optional Vue app instance
 */
function _getCurrentUserState(name?: string, app?: App) {
  const key = _resolveAuthKey(
    name,
    app,
    (vueApp) => initialUserMap.has(vueApp) || authUserMap.has(vueApp)
  )
  const current = initialUserMap.get(key)
  if (current) return current

  let resolve!: (value: _Nullable<User>) => void
  const promise = new Promise<_Nullable<User>>((done) => {
    resolve = done
  })
  const pending: _UserState = [promise, resolve]
  initialUserMap.set(key, pending)
  return pending
}

/**
 * Returns a promise that resolves the current user once the user is loaded. Must be called after the firebase app is
 * initialized.
 * @param name - name of the firebase application
 * @param app - optional Vue app instance to isolate auth state per request
 */
export function getCurrentUser(
  name?: string,
  app?: App
): Promise<_Nullable<User>> {
  const userOrPromise = _getCurrentUserState(name, app)

  return Array.isArray(userOrPromise)
    ? userOrPromise[0]
    : Promise.resolve(userOrPromise.value)
}

function accountIdentity(user: _Nullable<User>): AccountIdentity | undefined {
  return user ? { uid: user.uid, tenantId: user.tenantId ?? null } : undefined
}

function accountChanged(
  previous: AccountIdentity | undefined,
  next: AccountIdentity | undefined
) {
  return (
    previous !== undefined &&
    (previous.uid !== next?.uid || previous.tenantId !== next?.tenantId)
  )
}

export function setupOnAuthStateChanged(
  user: Ref<_Nullable<User>>,
  auth: Auth,
  app: App,
  tenantId?: string
) {
  const firebaseApp = authFirebaseAppMap.get(app)
  const listener: AuthListener = {
    app,
    hasInitialUser: !!user.value,
    firebaseApp,
    user,
    loaded: false,
    account: accountIdentity(user.value),
  }
  const binding = isClient ? authBindings.get(toRaw(auth)) : undefined
  binding?.listeners.add(listener)
  // onAuthStateChanged doesn't trigger in all scenarios like when the user goes links an existing account and their
  // data is updated
  // https://github.com/firebase/firebase-js-sdk/issues/4227
  const unsubscribe = onIdTokenChanged(auth, (userData) => {
    const nextUser = userForTenant(userData, tenantId)
    if (binding) {
      // A filtered user can still supply credentials to the Firebase SDK.
      const nextAccount = accountIdentity(userData)
      const previousAccount = binding.account
      const changed = accountChanged(previousAccount, nextAccount)
      binding.account = nextAccount
      // Clear all scopes of this Auth before the first user's watcher runs.
      const scopes = new Set<App | FirebaseApp>()
      const authApp = toRaw(auth.app)
      if (changed) scopes.add(authApp)
      for (const peer of binding.listeners) {
        if (changed || accountChanged(peer.account, nextAccount)) {
          if (peer.hasInitialUser) discardInitialPayload(peer.app)
          scopes.add(peer.app)
          // If the SDK account was unknown, a mismatched render gives us no
          // assurance about existing fallback reads on the same Firebase app.
          if (!previousAccount && toRaw(peer.firebaseApp) === authApp) {
            scopes.add(authApp)
          }
        }
        // The account's scopes are cleared before any watcher can run.
        peer.account = nextAccount
      }
      for (const scope of scopes) clearInitialState(scope)
      let updated = false
      for (const peer of binding.listeners) {
        if (stageUser.get(peer.user)?.(nextUser)) updated = true
      }
      publishAuthUser(listener)
      if (updated) triggerRef(binding.update)
    } else {
      user.value = nextUser
      publishAuthUser(listener)
    }
  })

  const listeners = (firebaseApp && authListeners.get(firebaseApp)) || []
  if (isClient && firebaseApp) {
    listeners.push(listener)
    authListeners.set(firebaseApp, listeners)
    _moveAuthAlias(firebaseApp, listener)
  }

  getGlobalScope(auth.app, app).run(() => {
    onScopeDispose(() => {
      unsubscribe()
      binding?.listeners.delete(listener)
      if (authUserMap.get(app) === user) clearInitialUser(app)
      const index = listeners.indexOf(listener)
      if (index >= 0) listeners.splice(index, 1)
      if (firebaseApp && authUserMap.get(firebaseApp) === user) {
        _moveAuthAlias(firebaseApp, listeners[listeners.length - 1])
      }
    })
  })
}

function publishAuthUser(listener: AuthListener) {
  const { app, firebaseApp, user } = listener
  listener.loaded = true
  _setInitialUser(app, user)
  // An older listener must not replace a more recent app's alias.
  if (firebaseApp && authUserMap.get(firebaseApp) === user) {
    _setInitialUser(firebaseApp, user)
  }
}

/**
 * Context-free callers share the user of the latest app. Once it unmounts, they must follow an app that is still
 * mounted, or `getCurrentUser()` would never resolve.
 */
function _moveAuthAlias(firebaseApp: FirebaseApp, next?: AuthListener) {
  if (!next) {
    authUserMap.delete(firebaseApp)
    clearInitialUser(firebaseApp)
    return
  }
  authUserMap.set(firebaseApp, next.user)
  if (next.loaded) {
    _setInitialUser(firebaseApp, next.user)
  } else if (!Array.isArray(initialUserMap.get(firebaseApp))) {
    // A promise already handed out stays, the next app's listener resolves it.
    initialUserMap.delete(firebaseApp)
  }
}
