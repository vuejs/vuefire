import { deleteApp, initializeApp } from 'firebase/app'
import { type Auth, type User, inMemoryPersistence } from 'firebase/auth'
import { createApp } from 'vue'
import { expect, it } from 'vitest'
import {
  VueFire,
  VueFireAuthOptionsFromAuth,
  VueFireAuthWithDependencies,
  getCurrentUser,
  useCurrentUser,
} from '../../src'

it.each([undefined, 'named'])(
  'resolves navigation guards before and after auth initializes (%s)',
  async (name) => {
    const firebaseApp = initializeApp(
      { apiKey: 'demo-key', projectId: 'demo-vuefire' },
      name
    )
    try {
      const app = createApp({})
      app.use(VueFire, {
        firebaseApp,
        modules: [
          VueFireAuthWithDependencies({
            dependencies: { persistence: inMemoryPersistence },
          }),
        ],
      })

      const guard = getCurrentUser(name)
      const scoped = app.runWithContext(() => getCurrentUser(name))
      await expect(scoped).resolves.toBeNull()
      await expect(guard).resolves.toBeNull()
      expect(useCurrentUser(name)).toBe(useCurrentUser(name, app))
      await expect(getCurrentUser(name)).resolves.toBeNull()
    } finally {
      await deleteApp(firebaseApp)
    }
  }
)

it('unsubscribes only the unmounted app from shared auth updates', async () => {
  const firebaseApp = initializeApp({ projectId: 'demo-vuefire' }, 'lifecycle')
  const listeners = new Set<(user: User | null) => void>()
  const auth = {
    app: firebaseApp,
    onIdTokenChanged(listener: (user: User | null) => void) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  } as unknown as Auth
  function mount() {
    const app = createApp({ render: () => null })
    app.use(VueFire, {
      firebaseApp,
      modules: [VueFireAuthOptionsFromAuth({ auth })],
    })
    app.mount(document.createElement('div'))
    return app
  }

  try {
    const first = mount()
    const second = mount()
    const firstUser = useCurrentUser(undefined, first)
    expect(listeners.size).toBe(2)
    first.unmount()
    expect(listeners.size).toBe(1)
    listeners.forEach((notify) => notify(null))
    expect(firstUser.value).toBeUndefined()
    expect(useCurrentUser(undefined, second).value).toBeNull()
    await expect(getCurrentUser(firebaseApp.name)).resolves.toBeNull()
    second.unmount()
    expect(listeners.size).toBe(0)
  } finally {
    await deleteApp(firebaseApp)
  }
})
