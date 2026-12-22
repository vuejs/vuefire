import type { FirebaseApp } from 'firebase/app'
import type { Firestore } from 'firebase/firestore'
import type { App } from 'vue-demi'
import type { VueFireModule } from '../index'
import { _getCurrentVueApp } from '../app'
import { isClient } from '../shared'
import { configureFirestoreSSR } from '../ssr/initialState'

interface FirestoreContext {
  firebaseApp: FirebaseApp
  databaseId: string
  connect?: (db: Firestore) => void
}

// Nuxt can reuse a Firebase app across requests. The selection belongs to
// the Vue app and must also work after an await in server middleware.
let contexts: WeakMap<App, FirestoreContext> | undefined

/** @internal Installed by Nuxt only when a database was configured. */
export function _VueFireFirestore(
  databaseId: string,
  connect?: (db: Firestore) => void
): VueFireModule {
  return (firebaseApp, app) => {
    contexts ??= new WeakMap()
    contexts.set(app, { firebaseApp, databaseId, connect })
    if (!isClient && databaseId !== '(default)') {
      configureFirestoreSSR(app, firebaseApp.options.projectId!, databaseId)
    }
  }
}

export function getFirestoreContext(firebaseApp: FirebaseApp) {
  if (!contexts) return
  const app = _getCurrentVueApp(undefined, firebaseApp)
  const context = app && contexts.get(app)
  if (context?.firebaseApp === firebaseApp) return context
}
