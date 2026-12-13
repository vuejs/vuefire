import { FirebaseApp, getApp } from 'firebase/app'
import { type App, getCurrentInstance, inject, InjectionKey } from 'vue-demi'

// @internal
export const _FirebaseAppInjectionKey: InjectionKey<FirebaseApp> =
  Symbol('firebaseApp')

// @internal
export const _VueAppInjectionKey: InjectionKey<App> = Symbol('vuefireVueApp')

// @internal
export function _getCurrentVueApp(app?: App): App | undefined {
  return (
    app ||
    (getCurrentInstance() &&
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
    (getCurrentInstance() &&
      inject(
        _FirebaseAppInjectionKey,
        // avoid the inject not found warning
        null
      )) ||
    getApp(name)
  )
}
