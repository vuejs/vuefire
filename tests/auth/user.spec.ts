import { deleteApp, initializeApp } from 'firebase/app'
import {
  type Auth,
  type User,
  browserPopupRedirectResolver,
  inMemoryPersistence,
} from 'firebase/auth'
import { createApp } from 'vue'
import { expect, it } from 'vitest'
import {
  VueFire,
  VueFireAuth,
  VueFireAuthOptionsFromAuth,
  VueFireAuthWithDependencies,
  getCurrentUser,
  useCurrentUser,
  useFirebaseAuth,
} from '../../src'

it('initializes default Auth with the Node SDK in a simulated browser', async () => {
  // Fail if Vitest stops loading the Node build, which this test is about.
  expect(typeof browserPopupRedirectResolver).not.toBe('function')
  const firebaseApp = initializeApp(
    { apiKey: 'demo-key', projectId: 'demo-vuefire' },
    'default-auth'
  )
  try {
    const app = createApp({})
    app.use(VueFire, { firebaseApp, modules: [VueFireAuth()] })
    const auth = app.runWithContext(() => useFirebaseAuth())
    expect(auth?.app).toBe(firebaseApp)
    await expect(getCurrentUser(firebaseApp.name)).resolves.toBeNull()
  } finally {
    await deleteApp(firebaseApp)
  }
})

it('reports a missing auth module before the first listener is installed', async () => {
  const firebaseApp = initializeApp(
    { projectId: 'demo-vuefire' },
    'missing-auth'
  )
  try {
    const app = createApp({})
    app.use(VueFire, { firebaseApp })
    expect(() => useCurrentUser(firebaseApp.name, app)).toThrow(
      /before the VueFireAuth/
    )
  } finally {
    await deleteApp(firebaseApp)
  }
})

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

function setupSharedAuth(name: string) {
  const firebaseApp = initializeApp({ projectId: 'demo-vuefire' }, name)
  const listeners = new Set<(user: User | null) => void>()
  const auth = {
    app: firebaseApp,
    onIdTokenChanged(listener: (user: User | null) => void) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  } as unknown as Auth
  function mount(...extra: Array<() => void>) {
    const app = createApp({ render: () => null })
    app.use(VueFire, {
      firebaseApp,
      modules: [VueFireAuthOptionsFromAuth({ auth }), ...extra],
    })
    app.mount(document.createElement('div'))
    return app
  }
  return { firebaseApp, listeners, mount }
}

it('settles a waiting guard when the only Auth installation fails', async () => {
  const { firebaseApp, listeners, mount } = setupSharedAuth('failed-auth')
  try {
    const guard = getCurrentUser(firebaseApp.name)
    expect(() =>
      mount(() => {
        throw new Error('module failed')
      })
    ).toThrow('module failed')
    expect(listeners.size).toBe(0)
    await expect(guard).resolves.toBeNull()

    const replacement = mount()
    const next = getCurrentUser(firebaseApp.name)
    listeners.forEach((notify) => notify({ uid: 'new' } as User))
    await expect(next).resolves.toMatchObject({ uid: 'new' })
    replacement.unmount()
  } finally {
    await deleteApp(firebaseApp)
  }
})

it('unsubscribes only the unmounted app from shared auth updates', async () => {
  const { firebaseApp, listeners, mount } = setupSharedAuth('lifecycle')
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

it.each(['loaded', 'loading'])(
  'follows the app that is still mounted when the latest one unmounts while %s',
  async (state) => {
    const { firebaseApp, listeners, mount } = setupSharedAuth('shared-' + state)
    const { name } = firebaseApp
    const user = { uid: 'a' } as User
    const load = () => listeners.forEach((notify) => notify(user))
    try {
      const first = mount()
      const second = mount()
      if (state === 'loaded') load()
      const guard = getCurrentUser(name)
      second.unmount()
      const laterGuard = getCurrentUser(name)
      if (state === 'loading') load()
      await expect(guard).resolves.toEqual(user)
      await expect(laterGuard).resolves.toEqual(user)
      expect(useCurrentUser(name)).toBe(useCurrentUser(undefined, first))

      listeners.forEach((notify) => notify(null))
      await expect(getCurrentUser(name)).resolves.toBeNull()
      first.unmount()
      expect(() => useCurrentUser(name)).toThrow(/before the VueFireAuth/)
    } finally {
      await deleteApp(firebaseApp)
    }
  }
)

it('waits for the remaining app when only the unmounted one had loaded', async () => {
  const { firebaseApp, listeners, mount } = setupSharedAuth('handover')
  try {
    mount()
    const second = mount()
    const [notifyFirst, notifySecond] = [...listeners]
    notifySecond({ uid: 'old' } as User)
    second.unmount()
    const guard = getCurrentUser(firebaseApp.name)
    notifyFirst({ uid: 'new' } as User)
    await expect(guard).resolves.toMatchObject({ uid: 'new' })
  } finally {
    await deleteApp(firebaseApp)
  }
})
