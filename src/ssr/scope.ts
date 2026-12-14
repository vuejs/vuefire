import type { FirebaseApp } from 'firebase/app'
import type { App } from 'vue-demi'
import { _getCurrentVueApp, useFirebaseApp } from '../app'
import { isClient } from '../shared'

// Legacy calls outside setup identify only the Firebase app. Never keep an
// SSR request alive or let a second installation take over the first one's key.
// A browser has a single visitor, so the latest installation can own the key.
const owners = new WeakMap<FirebaseApp, WeakRef<App> | null>()

export function registerSSRApp(firebaseApp: FirebaseApp, app: App) {
  const owner = owners.get(firebaseApp)
  if ((isClient || owner === undefined) && typeof WeakRef !== 'undefined') {
    owners.set(firebaseApp, new WeakRef(app))
  } else if (owner?.deref() !== app) {
    owners.set(firebaseApp, null)
  }
}

export function getSSRScope(firebaseApp?: FirebaseApp, app?: App) {
  const vueApp = _getCurrentVueApp(app)
  if (vueApp) return vueApp

  firebaseApp ||= useFirebaseApp()
  const owner = owners.get(firebaseApp)
  // Bindings used without installing the VueFire plugin.
  if (owner === undefined) return firebaseApp
  const singleApp = owner?.deref()
  if (singleApp) return singleApp
  if (isClient) return firebaseApp
  throw new Error(
    '[VueFire] Cannot infer the Vue app for SSR. Pass the Vue app explicitly or use app.runWithContext().'
  )
}
