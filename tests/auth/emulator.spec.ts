import { createApp } from 'vue'
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from 'vitest'
import { deleteApp, initializeApp } from 'firebase/app'
import {
  EmailAuthProvider,
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  inMemoryPersistence,
  initializeAuth,
  signOut,
} from 'firebase/auth'
import {
  VueFire,
  VueFireAuthOptionsFromAuth,
  getCurrentUser,
  updateCurrentUserProfile,
  useCurrentUser,
  useIsCurrentUserLoaded,
} from '../../src'
// experimental and not exported from the package entry
import { updateCurrentUserEmail } from '../../src/auth/user'

// Auth needs an API key, which the shared app in ../utils does not have.
// The default app keeps the context-free helpers like getCurrentUser() simple.
const firebaseApp = initializeApp({
  apiKey: 'demo-key',
  projectId: process.env.GCLOUD_PROJECT || 'demo-vuefire',
})
const AUTH_EMULATOR = 'http://127.0.0.1:9099'
const auth = initializeAuth(firebaseApp, { persistence: inMemoryPersistence })
connectAuthEmulator(auth, AUTH_EMULATOR, { disableWarnings: true })

const password = 'correct-horse'

async function signUp() {
  const email = `ada-${crypto.randomUUID()}@example.com`
  const { user } = await createUserWithEmailAndPassword(auth, email, password)
  // Keep the account reference even when the test signs out.
  onTestFinished(() => user.delete())
  await vi.waitFor(() => expect(useCurrentUser().value?.uid).toBe(user.uid))
  return { user, email }
}

describe('Auth with the emulator', () => {
  const app = createApp({ render: () => null })
  beforeAll(() => {
    app.use(VueFire, {
      firebaseApp,
      modules: [VueFireAuthOptionsFromAuth({ auth })],
    })
    app.mount(document.createElement('div'))
  })

  afterAll(async () => {
    app.unmount()
    await deleteApp(firebaseApp)
  })

  it('reports when the initial user has loaded', async () => {
    const loaded = useIsCurrentUserLoaded()
    await getCurrentUser()
    expect(loaded.value).toBe(true)
  })

  it('does nothing without a signed in user', async () => {
    await expect(
      updateCurrentUserProfile({ displayName: 'Nobody' })
    ).resolves.toBeUndefined()
    await expect(
      updateCurrentUserEmail(
        'nobody@example.com',
        EmailAuthProvider.credential('nobody@example.com', password)
      )
    ).resolves.toBeUndefined()
  })

  it('updates the profile of the current user', async () => {
    await signUp()
    const currentUser = useCurrentUser()

    await updateCurrentUserProfile({
      displayName: 'Ada',
      photoURL: 'https://example.com/ada.png',
    })
    expect(currentUser.value).toMatchObject({
      displayName: 'Ada',
      photoURL: 'https://example.com/ada.png',
    })
  })

  it('updates the email of the current user', async () => {
    const { user, email } = await signUp()
    const newEmail = `lovelace-${crypto.randomUUID()}@example.com`
    await updateCurrentUserEmail(
      newEmail,
      EmailAuthProvider.credential(email, password)
    )
    expect(useCurrentUser().value?.email).toBe(newEmail)
    // the emulator stored the change too
    await user.reload()
    expect(user.email).toBe(newEmail)
  })

  it('clears the current user on sign out', async () => {
    await signUp()
    await signOut(auth)
    await expect(getCurrentUser()).resolves.toBeNull()
    expect(useCurrentUser().value).toBeNull()
  })
})
