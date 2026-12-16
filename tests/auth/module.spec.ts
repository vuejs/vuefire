import { createApp } from 'vue'
import { afterEach, expect, it, vi } from 'vitest'
import type { FirebaseApp } from 'firebase/app'
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  browserSessionPersistence,
  indexedDBLocalPersistence,
  initializeAuth,
} from 'firebase/auth'
import { VueFire, VueFireAuth, useFirebaseAuth } from '../../src'

// Simulate the browser SDK. The Node SDK's defaults are covered in user.spec.ts.
const auth = vi.hoisted(() => ({ onIdTokenChanged: vi.fn(() => () => {}) }))
vi.mock('firebase/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('firebase/auth')>()),
  // Node aliases all three persistence exports to the same implementation.
  indexedDBLocalPersistence: vi.fn(),
  browserLocalPersistence: vi.fn(),
  browserSessionPersistence: vi.fn(),
  browserPopupRedirectResolver: vi.fn(),
  initializeAuth: vi.fn(() => auth),
  onIdTokenChanged: vi.fn(() => () => {}),
}))

afterEach(() => {
  vi.restoreAllMocks()
})

it('initializes Auth with the browser dependencies', () => {
  const firebaseApp = { name: 'vuefire-auth', options: {} } as FirebaseApp
  const app = createApp({}).use(VueFire, {
    firebaseApp,
    modules: [VueFireAuth()],
  })
  expect(initializeAuth).toHaveBeenCalledWith(firebaseApp, {
    popupRedirectResolver: browserPopupRedirectResolver,
    persistence: [
      indexedDBLocalPersistence,
      browserLocalPersistence,
      browserSessionPersistence,
    ],
  })
  expect(app.runWithContext(() => useFirebaseAuth())).toBe(auth)
})

it('warns that useFirebaseAuth() ignores the name', () => {
  const app = createApp({}).use(VueFire, {
    firebaseApp: { name: 'legacy', options: {} } as FirebaseApp,
    modules: [VueFireAuth()],
  })
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const provided = app.runWithContext(() => {
    // @ts-expect-error: the name was removed from the public signature
    return useFirebaseAuth('legacy')
  })
  expect(provided).toBe(auth)
  expect(warn).toHaveBeenCalledWith(
    expect.stringContaining('no longer accepts a name parameter')
  )
})
