import { createApp } from 'vue'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { initializeApp } from 'firebase/app'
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

// every run signs up new accounts in the shared emulator
const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
const email = `ada-${id}@example.com`
const password = 'correct-horse'

describe('Auth with the emulator', () => {
  beforeAll(() => {
    createApp({}).use(VueFire, {
      firebaseApp,
      modules: [VueFireAuthOptionsFromAuth({ auth })],
    })
  })

  afterAll(async () => {
    await auth.currentUser?.delete()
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
    const { user } = await createUserWithEmailAndPassword(auth, email, password)
    const currentUser = useCurrentUser()
    await vi.waitFor(() => expect(currentUser.value?.uid).toBe(user.uid))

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
    const newEmail = `lovelace-${id}@example.com`
    await updateCurrentUserEmail(
      newEmail,
      EmailAuthProvider.credential(email, password)
    )
    expect(useCurrentUser().value?.email).toBe(newEmail)
    // the emulator stored the change too
    await auth.currentUser!.reload()
    expect(auth.currentUser!.email).toBe(newEmail)
  })

  it('clears the current user on sign out', async () => {
    const uid = auth.currentUser!.uid
    // keep a reference to delete the account afterwards
    const user = auth.currentUser!
    await signOut(auth)
    await expect(getCurrentUser()).resolves.toBeNull()
    expect(useCurrentUser().value).toBeNull()
    await auth.updateCurrentUser(user)
    expect(auth.currentUser?.uid).toBe(uid)
  })
})
