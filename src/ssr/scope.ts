import type { FirebaseApp } from 'firebase/app'
import { onScopeDispose, type App } from 'vue-demi'
import { _getCurrentVueApp, useFirebaseApp } from '../app'
import { getGlobalScope } from '../globals'
import { isClient } from '../shared'

// Legacy calls outside setup identify only the Firebase app. Never keep an
// SSR request alive or let a second installation take over the first one's key.
// A browser has a single visitor, so the latest installation can own the key.
interface Owner {
  ref?: Pick<WeakRef<App>, 'deref'>
  // Present only while browser modules are installing. Null means no prior app.
  previous?: Owner | null
  // Only bindings created during a failed installation keep this owner alive.
  failedApp?: App
}
const owners = new WeakMap<FirebaseApp, Owner>()

export function registerSSRApp(firebaseApp: FirebaseApp, app: App) {
  const previous = owners.get(firebaseApp)
  const current: Owner = {}
  if (isClient) {
    current.previous = previous ?? null
    // Without WeakRef, keep a browser-only owner until the app unmounts.
    current.ref =
      typeof WeakRef === 'undefined' ? { deref: () => app } : new WeakRef(app)
    getGlobalScope(firebaseApp, app).run(() => {
      onScopeDispose(() => {
        current.ref = undefined
        if (owners.get(firebaseApp) === current) owners.delete(firebaseApp)
      })
    })
  } else if (
    typeof WeakRef !== 'undefined' &&
    (!previous || previous.ref?.deref() === app)
  ) {
    current.ref = new WeakRef(app)
  }
  owners.set(firebaseApp, current)

  return {
    commit() {
      delete current.previous
    },
    rollback() {
      delete current.previous
      current.failedApp = app
      // A module may install another app or unmount the previous one before throwing.
      if (owners.get(firebaseApp) !== current) return
      if (previous && (!isClient || previous.ref))
        owners.set(firebaseApp, previous)
      else owners.delete(firebaseApp)
    },
  }
}

// Resolve once per read or subscription, so a late denial still targets the
// app that started it. Only context-free browser reads follow app replacements.
export function createReadScopeResolver(
  firebaseApp: FirebaseApp,
  app = _getCurrentVueApp()
) {
  if (app) return () => app

  const origin = owners.get(firebaseApp)
  if (!isClient) {
    // A binding can start without a source before VueFire is installed.
    let scope: App | FirebaseApp | undefined
    return () => (scope ??= origin?.failedApp ?? getSSRScope(firebaseApp))
  }

  return () => {
    if (origin?.failedApp) return origin.failedApp
    // Existing browser bindings skip installations still in progress.
    let owner = owners.get(firebaseApp)
    while (owner && owner !== origin && owner.previous !== undefined) {
      owner = owner.previous ?? undefined
    }
    return owner?.ref?.deref() ?? firebaseApp
  }
}

export function getSSRScope(firebaseApp?: FirebaseApp, app?: App) {
  const vueApp = _getCurrentVueApp(app, firebaseApp)
  if (vueApp) return vueApp

  firebaseApp ||= useFirebaseApp()
  const owner = owners.get(firebaseApp)
  // Bindings used without installing the VueFire plugin.
  if (owner === undefined) return firebaseApp
  const singleApp = owner.ref?.deref()
  if (singleApp) return singleApp
  if (isClient) return firebaseApp
  throw new Error(
    '[VueFire] Cannot infer the Vue app for SSR. Pass the Vue app explicitly or use app.runWithContext().'
  )
}
