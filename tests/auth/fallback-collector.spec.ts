import { initializeAuth, type Auth, type User } from 'firebase/auth'
import { getDownloadURL, ref } from 'firebase/storage'
import { createApp, effectScope } from 'vue'
import { expect, it, onTestFinished, vi } from 'vitest'
import {
  usePendingPromises,
  useSSRInitialState,
  useStorageFileUrl,
  VueFire,
  VueFireAuth,
} from '../../src'
import { firebaseApp, storage } from '../utils'

vi.mock('firebase/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('firebase/auth')>()),
  initializeAuth: vi.fn(),
}))
vi.mock('firebase/storage', async (importOriginal) => ({
  ...(await importOriginal<typeof import('firebase/storage')>()),
  getDownloadURL: vi.fn(),
}))

it('keeps a FirebaseApp collector when a foreign tenant Vue app rolls back', async () => {
  const file = ref(storage, 'reports/fallback.pdf')
  const key = file.toString()
  const scope = effectScope()
  onTestFinished(() => scope.stop())
  let respond!: (url: string) => void
  vi.mocked(getDownloadURL).mockReturnValueOnce(
    new Promise((resolve) => (respond = resolve))
  )
  scope.run(() => useStorageFileUrl(file))
  const pending = usePendingPromises(firebaseApp)
  const fallback = useSSRInitialState(undefined, firebaseApp)

  const auth = {
    app: firebaseApp,
    tenantId: null,
    onIdTokenChanged: () => () => {},
  } as unknown as Auth
  vi.mocked(initializeAuth).mockReturnValueOnce(auth)
  const app = createApp({})
  const local = useSSRInitialState(undefined, firebaseApp, app)
  local.s[key] = 'foreign tenant'
  expect(() =>
    app.use(VueFire, {
      firebaseApp,
      modules: [
        VueFireAuth({
          tenantId: 'allowed',
          initialUser: { uid: 'user', tenantId: 'foreign' } as User,
        }),
        () => {
          throw new Error('installation failed')
        },
      ],
    })
  ).toThrow('installation failed')
  expect(local.s[key]).toBeUndefined()
  expect(useSSRInitialState(undefined, firebaseApp)).toBe(fallback)

  respond('valid fallback')
  await expect(pending).resolves.toEqual([[key, 'valid fallback']])
  expect(fallback.s[key]).toBe('valid fallback')
})
