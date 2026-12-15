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
} from 'firebase/auth'
import { VueFire, VueFireAuthOptionsFromAuth, useCurrentUser } from '../../src'
import { updateCurrentUserEmail } from '../../src/auth/user'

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
  onTestFinished(() => user.delete())
  await vi.waitFor(() => expect(useCurrentUser().value?.uid).toBe(user.uid))
  return { user, email }
}

describe('updateCurrentUserEmail', () => {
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

  it('keeps the original email when reauthentication fails', async () => {
    const { user, email } = await signUp()
    await expect(
      updateCurrentUserEmail(
        `lovelace-${crypto.randomUUID()}@example.com`,
        EmailAuthProvider.credential(email, 'wrong-password')
      )
    ).rejects.toMatchObject({ code: 'auth/wrong-password' })
    await user.reload()
    expect(user.email).toBe(email)
    expect(useCurrentUser().value?.email).toBe(email)
  })
})
