import { FirebaseApp, getApp } from 'firebase/app'
import * as VueDemi from 'vue-demi'
import { type App, inject, InjectionKey } from 'vue-demi'

// Vue 3.3 added app.runWithContext() and hasInjectionContext() together.
// Older Vue versions only support injection from a component.
// Direct property reads let bundlers drop unused Vue exports. The alias
// avoids a duplicate Vue auto-import in linked Nuxt builds.
const canInject = VueDemi.hasInjectionContext ?? VueDemi.getCurrentInstance

// @internal
export const _FirebaseAppInjectionKey: InjectionKey<FirebaseApp> =
  Symbol('firebaseApp')

// @internal
export const _VueAppInjectionKey: InjectionKey<App> = Symbol('vuefireVueApp')

// Keep only the framework lookup here. The apps belong to the active request
// and must be resolved again on every call, including after an await.
export type _AppContextResolver = () =>
  | { vueApp: App; firebaseApp: FirebaseApp }
  | undefined
let getAppContext: _AppContextResolver | undefined

export function _setAppContextResolver(
  resolve: _AppContextResolver | undefined
) {
  const previous = getAppContext
  // Nested installations can supply the very same lookup function.
  const current = resolve && (() => resolve())
  getAppContext = current
  return () => {
    if (getAppContext === current) getAppContext = previous
  }
}

// @internal
export function _getCurrentVueApp(
  app?: App,
  firebaseApp?: FirebaseApp
): App | undefined {
  if (app) return app
  const injected = canInject() && inject(_VueAppInjectionKey, null)
  if (injected) return injected

  // A different Firebase app must resolve its own SSR owner.
  const context = getAppContext?.()
  if (!firebaseApp || context?.firebaseApp === firebaseApp)
    return context?.vueApp
}

/**
 * Gets the firebase app instance.
 *
 * @param name - optional firebase app name
 * @returns the firebase app
 */
export function useFirebaseApp(name?: string): FirebaseApp {
  if (name) return getApp(name)
  return (
    (canInject() &&
      inject(
        _FirebaseAppInjectionKey,
        // avoid the inject not found warning
        null
      )) ||
    getAppContext?.()?.firebaseApp ||
    getApp()
  )
}
