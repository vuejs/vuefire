import { deleteApp, initializeApp } from 'firebase/app'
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
  VueFireAuthOptionsFromAuth,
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

function collectFallback() {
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
  return { key, pending, fallback, respond }
}

function mockAuth(app = firebaseApp, currentUser: User | null = null) {
  let notify!: (user: User | null) => void
  const auth = {
    app,
    tenantId: null,
    currentUser,
    onIdTokenChanged(callback: typeof notify) {
      notify = callback
      return () => {}
    },
  }
  return {
    auth: auth as unknown as Auth,
    observe(user: User | null) {
      auth.currentUser = user
      notify(user)
    },
  }
}

it('keeps a FirebaseApp collector when a foreign tenant Vue app rolls back', async () => {
  const { key, pending, fallback, respond } = collectFallback()

  const { auth } = mockAuth()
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

it.each([true, false])(
  'checks FirebaseApp fallback against the known browser account (known: %s)',
  async (known) => {
    const { key, pending, fallback, respond } = collectFallback()
    const browserUser = { uid: 'browser', tenantId: null } as User
    const { auth, observe } = mockAuth(firebaseApp, known ? browserUser : null)
    const app = createApp({ render: () => null }).use(VueFire, {
      firebaseApp,
      modules: [
        VueFireAuthOptionsFromAuth({
          auth,
          initialUser: { uid: 'render' } as User,
        }),
      ],
    })
    app.mount(document.createElement('div'))
    onTestFinished(() => app.unmount())
    const state = useSSRInitialState(undefined, firebaseApp, app)
    state.s[key] = 'render payload'

    observe(browserUser)
    expect(state.s[key]).toBeUndefined()
    respond('browser response')
    await expect(pending).resolves.toEqual([
      [key, known ? 'browser response' : null],
    ])
    if (known) expect(fallback.s[key]).toBe('browser response')
  }
)

it('keeps another FirebaseApp fallback when a supplied Auth changes tenant', async () => {
  const { key, pending, fallback, respond } = collectFallback()
  const authApp = initializeApp({ projectId: 'demo-vuefire' }, 'fallback-auth')
  onTestFinished(() => deleteApp(authApp))
  const initialUser = { uid: 'shared', tenantId: 'first' } as User
  const { auth, observe } = mockAuth(authApp, initialUser)
  const app = createApp({ render: () => null }).use(VueFire, {
    firebaseApp,
    modules: [VueFireAuthOptionsFromAuth({ auth, initialUser })],
  })
  app.mount(document.createElement('div'))
  onTestFinished(() => app.unmount())
  const state = useSSRInitialState(undefined, firebaseApp, app)
  state.s[key] = 'old Vue app'
  const authState = useSSRInitialState(undefined, authApp)
  authState.s[key] = 'old Auth app'

  observe(initialUser)
  observe({ ...initialUser, tenantId: 'second' })
  expect(state.s[key]).toBeUndefined()
  expect(authState.s[key]).toBeUndefined()

  respond('independent fallback')
  await expect(pending).resolves.toEqual([[key, 'independent fallback']])
  expect(fallback.s[key]).toBe('independent fallback')
})
