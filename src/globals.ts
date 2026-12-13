import type { FirebaseApp } from 'firebase/app'
import { App, EffectScope, effectScope } from 'vue-demi'

// @internal
const scopeMap = new WeakMap<App, EffectScope>()

/**
 * Stops and removes the VueFire global scope for the given Vue app.
 * @internal
 */
export function _stopGlobalScope(app: App) {
  const scope = scopeMap.get(app)
  if (scope) {
    scope.stop()
    scopeMap.delete(app)
  }
}

/**
 * Gets the VueFire global scope for the current Vue app. Creates one if it doesn't exist.
 * @internal
 *
 * @param _firebaseApp - Firebase app (kept for backwards compatibility)
 * @param app - Vue App
 * @returns
 */
export function getGlobalScope(_firebaseApp: FirebaseApp, app: App) {
  if (!scopeMap.has(app)) {
    const scope = effectScope(true)
    scopeMap.set(app, scope)
    const { unmount } = app
    // dispose up the scope when the app is unmounted
    app.unmount = () => {
      unmount.call(app)
      _stopGlobalScope(app)
    }
  }

  return scopeMap.get(app)!
}
