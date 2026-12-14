import { FirebaseApp, getApp } from 'firebase/app'
import * as VueDemi from 'vue-demi'
import { type App, inject, InjectionKey } from 'vue-demi'

// Vue 3.3 added app.runWithContext() and hasInjectionContext() together.
// Older Vue versions only support injection from a component.
// Avoid a duplicate Vue auto-import when Nuxt transforms a linked VueFire build.
const { hasInjectionContext: canInject = VueDemi.getCurrentInstance } = VueDemi

// @internal
export const _FirebaseAppInjectionKey: InjectionKey<FirebaseApp> =
  Symbol('firebaseApp')

// @internal
export const _VueAppInjectionKey: InjectionKey<App> = Symbol('vuefireVueApp')

// @internal
export function _getCurrentVueApp(app?: App): App | undefined {
  return (
    app ||
    (canInject() &&
      inject(
        _VueAppInjectionKey,
        // avoid the inject not found warning
        null
      )) ||
    undefined
  )
}

/**
 * Gets the firebase app instance.
 *
 * @param name - optional firebase app name
 * @returns the firebase app
 */
export function useFirebaseApp(name?: string): FirebaseApp {
  return (
    (canInject() &&
      inject(
        _FirebaseAppInjectionKey,
        // avoid the inject not found warning
        null
      )) ||
    getApp(name)
  )
}
