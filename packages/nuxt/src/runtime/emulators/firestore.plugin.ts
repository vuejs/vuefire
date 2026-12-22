import {
  getFirestore,
  connectFirestoreEmulator,
  type Firestore,
} from 'firebase/firestore'
import type { FirebaseApp } from 'firebase/app'
import { logger } from '../logging'
import { defineNuxtPlugin, useRuntimeConfig } from '#imports'

/**
 * Setups the Firestore Emulators
 */
export default defineNuxtPlugin((nuxtApp) => {
  const firebaseApp = nuxtApp.$firebaseApp as FirebaseApp

  const {
    public: { vuefire },
  } = useRuntimeConfig()

  const host = vuefire?.emulators?.firestore?.host
  const port = vuefire?.emulators?.firestore?.port

  if (!host || !port) {
    logger.warn('Firestore emulator not connected, missing host or port')
    return
  }

  const address = `${host}:${port}`
  const connect = (db: Firestore) => {
    if (connectedEmulators.get(db) === address) return
    // An earlier plugin may already have used this database. Older SDKs
    // reject even a second connection to the same emulator after the first read.
    const { settings } = db.toJSON() as {
      settings?: { host: string; ssl: boolean }
    }
    if (settings?.host !== address || settings.ssl !== false) {
      connectFirestoreEmulator(db, host, port)
      logger.info(`Firestore emulator connected to http://${address}`)
    }
    connectedEmulators.set(db, address)
  }
  connect(getFirestore(firebaseApp))
  // Every Nuxt request needs the callback even when it reuses an SDK app.
  nuxtApp._vuefireConnectFirestore = connect
})

const connectedEmulators = new WeakMap<Firestore, string>()
