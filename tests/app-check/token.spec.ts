import { afterEach, expect, it, vi } from 'vitest'
import { createApp } from 'vue'
import { initializeApp, deleteApp } from 'firebase/app'
import {
  getToken,
  onTokenChanged,
  type AppCheckOptions,
} from 'firebase/app-check'
import {
  VueFire,
  VueFireAppCheck,
  useAppCheck,
  useAppCheckToken,
} from '../../src'
// not exported from the package entry
import { getAppCheckToken } from '../../src/app-check'

const appCheck = vi.hoisted(() => ({ name: 'app-check' }))
vi.mock('firebase/app-check', () => ({
  initializeAppCheck: vi.fn(() => appCheck),
  onTokenChanged: vi.fn(),
  getToken: vi.fn(async () => ({ token: 'fresh-token' })),
}))

const apps: ReturnType<typeof initializeApp>[] = []
afterEach(async () => {
  vi.clearAllMocks()
  await Promise.all(apps.splice(0).map((app) => deleteApp(app)))
})

function setup(name: string) {
  const firebaseApp = initializeApp({ projectId: 'demo-vuefire' }, name)
  apps.push(firebaseApp)
  const app = createApp({}).use(VueFire, {
    firebaseApp,
    modules: [VueFireAppCheck({ provider: {} as AppCheckOptions['provider'] })],
  })
  return { app, firebaseApp }
}

it('exposes the token and follows token changes', () => {
  const { app } = setup('app-check-token')
  const token = app.runWithContext(() => useAppCheckToken())
  expect(token.value).toBeUndefined()

  const [[instance, listener]] = vi.mocked(onTokenChanged).mock.calls
  expect(instance).toBe(appCheck)
  ;(listener as (token: { token: string }) => void)({ token: 'next-token' })
  expect(token.value).toBe('next-token')
})

it('returns the App Check instance of a named app', () => {
  setup('app-check-named')
  expect(useAppCheck('app-check-named')).toBe(appCheck)
})

it('gets a token for a named app, forcing a refresh when asked', async () => {
  setup('app-check-get')
  await expect(getAppCheckToken('app-check-get', true)).resolves.toEqual({
    token: 'fresh-token',
  })
  expect(getToken).toHaveBeenCalledWith(appCheck, true)
})

it('returns an empty token when App Check is not installed', async () => {
  const firebaseApp = initializeApp({ projectId: 'demo-vuefire' }, 'no-check')
  apps.push(firebaseApp)
  await expect(getAppCheckToken('no-check')).resolves.toEqual({ token: '' })
  expect(getToken).not.toHaveBeenCalled()
})
