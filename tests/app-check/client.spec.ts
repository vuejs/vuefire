import { afterEach, expect, it, vi } from 'vitest'
import { createApp } from 'vue'
import type { FirebaseApp } from 'firebase/app'
import { initializeAppCheck, type AppCheckOptions } from 'firebase/app-check'
import { VueFireAppCheck } from '../../src/app-check'

vi.mock('firebase/app-check', () => ({
  initializeAppCheck: vi.fn(() => ({})),
  onTokenChanged: vi.fn(),
}))

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

it.each(['production', 'development'] as const)(
  'keeps debug credentials out of SDK options in %s',
  (env) => {
    vi.stubEnv('NODE_ENV', env)
    vi.stubGlobal('FIREBASE_APPCHECK_DEBUG_TOKEN', undefined)
    const provider = {} as AppCheckOptions['provider']
    const firebaseApp = {} as FirebaseApp
    VueFireAppCheck({ provider, debug: 'test-debug-value' })(
      firebaseApp,
      createApp({})
    )
    expect(initializeAppCheck).toHaveBeenCalledWith(firebaseApp, { provider })
    expect(Reflect.get(self, 'FIREBASE_APPCHECK_DEBUG_TOKEN')).toBe(
      env === 'production' ? undefined : 'test-debug-value'
    )
  }
)
