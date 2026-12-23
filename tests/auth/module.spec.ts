import { createApp, reactive } from 'vue'
import { afterEach, expect, expectTypeOf, it, vi } from 'vitest'
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app'
import {
  type Auth,
  type User,
  browserLocalPersistence,
  browserPopupRedirectResolver,
  browserSessionPersistence,
  indexedDBLocalPersistence,
  initializeAuth,
} from 'firebase/auth'
import {
  VueFire,
  VueFireAuth,
  VueFireAuthOptionsFromAuth,
  VueFireAuthWithDependencies,
  getCurrentUser,
  useCurrentUser,
  useFirebaseAuth,
  useSSRInitialState,
} from '../../src'

// Simulate the browser SDK. The Node SDK's defaults are covered in user.spec.ts.
vi.mock('firebase/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('firebase/auth')>()),
  // Node aliases all three persistence exports to the same implementation.
  indexedDBLocalPersistence: vi.fn(),
  browserLocalPersistence: vi.fn(),
  browserSessionPersistence: vi.fn(),
  browserPopupRedirectResolver: vi.fn(),
  initializeAuth: vi.fn(),
}))

afterEach(() => {
  vi.mocked(initializeAuth).mockReset()
  vi.restoreAllMocks()
})

function mockAuth(tenantId: string | null = null) {
  const firebaseApp = { name: 'vuefire-auth', options: {} } as FirebaseApp
  const auth = {
    app: firebaseApp,
    tenantId,
    onIdTokenChanged: vi.fn((_notify: (user: User | null) => void) => () => {}),
  }
  vi.mocked(initializeAuth).mockReturnValue(auth as unknown as Auth)
  return { auth, firebaseApp }
}

it('initializes Auth with the browser dependencies', () => {
  const { auth, firebaseApp } = mockAuth()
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

const alice = { uid: 'shared', tenantId: 'a' } as User
const bob = { uid: 'shared', tenantId: 'b' } as User

it.each([null, 'a'])(
  'keeps an initial user distinct from tenant options (Auth tenant %s)',
  (tenantId) => {
    const { auth, firebaseApp } = mockAuth(tenantId)
    const app = createApp({}).use(VueFire, {
      firebaseApp,
      modules: [VueFireAuth(alice)],
    })
    const user = useCurrentUser(undefined, app)
    expect(user.value).toEqual(alice)
    expect(auth.tenantId).toBe(tenantId)
    auth.tenantId = 'b'
    const [[notify]] = auth.onIdTokenChanged.mock.calls
    notify(bob)
    expect(user.value).toEqual(bob)
  }
)

it('sets the tenant before subscribing and hydrates a matching user', () => {
  const { auth, firebaseApp } = mockAuth()
  auth.onIdTokenChanged.mockImplementationOnce(() => {
    expect(auth.tenantId).toBe('a')
    return () => {}
  })
  const app = createApp({}).use(VueFire, {
    firebaseApp,
    modules: [VueFireAuth({ tenantId: 'a', initialUser: alice })],
  })
  expect(auth.onIdTokenChanged).toHaveBeenCalledOnce()
  expect(useCurrentUser(undefined, app).value).toEqual(alice)
})

it('does not mistake options with an undefined uid for a user', () => {
  const { auth, firebaseApp } = mockAuth()
  const app = createApp({}).use(VueFire, {
    firebaseApp,
    modules: [VueFireAuth({ tenantId: 'a', uid: undefined })],
  })
  expect(auth.tenantId).toBe('a')
  expect(useCurrentUser(undefined, app).value).toBeUndefined()
})

it('filters restored users and later token changes even when the UID matches', async () => {
  const { auth, firebaseApp } = mockAuth()
  const app = createApp({}).use(VueFire, {
    firebaseApp,
    modules: [
      VueFireAuthWithDependencies({
        tenantId: 'a',
        initialUser: bob,
        dependencies: { persistence: browserSessionPersistence },
      }),
    ],
  })
  expect(auth.tenantId).toBe('a')
  expect(initializeAuth).toHaveBeenLastCalledWith(firebaseApp, {
    persistence: browserSessionPersistence,
  })
  const user = useCurrentUser(undefined, app)
  expect(user.value).toBeNull()
  const guard = getCurrentUser(undefined, app)
  const [[notify]] = auth.onIdTokenChanged.mock.calls
  notify(bob)
  await expect(guard).resolves.toBeNull()
  notify(alice)
  expect(user.value).toEqual(alice)
  notify({ ...alice, tenantId: null })
  expect(user.value).toBeNull()
  notify(alice)
  notify(null)
  await expect(getCurrentUser(undefined, app)).resolves.toBeNull()
})

it('does not switch an Auth instance to a different tenant', () => {
  const { auth, firebaseApp } = mockAuth('a')
  expect(() =>
    VueFireAuth({ tenantId: 'b' })(firebaseApp, createApp({}))
  ).toThrow(/tenant/i)
  expect(auth.tenantId).toBe('a')
  expect(auth.onIdTokenChanged).not.toHaveBeenCalled()
})

it.each([
  { fixedFirst: true, proxied: false },
  { fixedFirst: false, proxied: false },
  { fixedFirst: true, proxied: true },
  { fixedFirst: false, proxied: true },
])(
  'does not mix fixed and unrestricted listeners (fixed first: $fixedFirst, proxied: $proxied)',
  ({ fixedFirst, proxied }) => {
    const { auth, firebaseApp } = mockAuth()
    const fixed = VueFireAuth({ tenantId: 'a' })
    const unrestricted = proxied
      ? VueFireAuthOptionsFromAuth({ auth: reactive(auth) as unknown as Auth })
      : VueFireAuth()
    const first = createApp({ render: () => null }).use(VueFire, {
      firebaseApp,
      modules: [fixedFirst ? fixed : unrestricted],
    })
    first.mount(document.createElement('div'))
    const second = fixedFirst ? unrestricted : fixed
    expect(() => second(firebaseApp, createApp({}))).toThrow(/tenant/i)
    expect(auth.tenantId).toBe(fixedFirst ? 'a' : null)
    expect(auth.onIdTokenChanged).toHaveBeenCalledOnce()
    first.unmount()
    second(firebaseApp, createApp({}))
    expect(auth.tenantId).toBe(fixedFirst ? null : 'a')
  }
)

it('settles a waiting guard on a tenant conflict only if no listener owns it', async ({
  onTestFinished,
}) => {
  const firebaseApp = initializeApp({ projectId: 'demo-vuefire' }, 'conflict')
  onTestFinished(() => deleteApp(firebaseApp))
  const { auth } = mockAuth('b')
  auth.app = firebaseApp
  const install = (tenantId: string) =>
    createApp({}).use(VueFire, {
      firebaseApp,
      modules: [VueFireAuth({ tenantId })],
    })

  const guard = getCurrentUser(firebaseApp.name)
  expect(() => install('a')).toThrow(/tenant/i)
  await expect(guard).resolves.toBeNull()

  install('b')
  const next = getCurrentUser(firebaseApp.name)
  expect(() => install('a')).toThrow(/tenant/i)
  const [[notify]] = auth.onIdTokenChanged.mock.calls
  notify(bob)
  await expect(next).resolves.toEqual(bob)
})

it('checks a supplied Auth independently of the plugin Firebase app', async ({
  onTestFinished,
}) => {
  const { auth, firebaseApp } = mockAuth()
  const other = initializeApp({ projectId: 'demo-vuefire' }, 'other')
  onTestFinished(() => deleteApp(other))
  const first = createApp({ render: () => null }).use(VueFire, {
    firebaseApp: other,
    modules: [VueFireAuthOptionsFromAuth({ auth: auth as unknown as Auth })],
  })
  first.mount(document.createElement('div'))
  const [[notify]] = auth.onIdTokenChanged.mock.calls
  notify(bob)
  const fixed = VueFireAuth({ tenantId: 'a' })
  expect(() => fixed(firebaseApp, createApp({}))).toThrow(/tenant/i)
  expect(auth.tenantId).toBeNull()

  const separate = mockAuth()
  separate.auth.app = other
  const second = createApp({ render: () => null })
  fixed(other, second)
  second.mount(document.createElement('div'))
  const guard = getCurrentUser(other.name)
  const [[notifySecond]] = separate.auth.onIdTokenChanged.mock.calls
  notifySecond(alice)
  await expect(guard).resolves.toEqual(alice)
  await expect(getCurrentUser(undefined, first)).resolves.toEqual(bob)
  await expect(getCurrentUser(undefined, second)).resolves.toEqual(alice)
  second.unmount()
  await expect(getCurrentUser(other.name)).resolves.toEqual(bob)
  first.unmount()
})

it('releases only the failed installation when apps share Auth', () => {
  const { auth, firebaseApp } = mockAuth()
  const unsubscribeOwner = vi.fn()
  const unsubscribeFailed = vi.fn()
  auth.onIdTokenChanged
    .mockReturnValueOnce(unsubscribeOwner)
    .mockReturnValueOnce(unsubscribeFailed)
  const fixed = VueFireAuth({ tenantId: 'a' })
  const owner = createApp({ render: () => null }).use(VueFire, {
    firebaseApp,
    modules: [fixed],
  })
  owner.mount(document.createElement('div'))
  const state = useSSRInitialState(undefined, firebaseApp, owner)
  const failure = new Error('module failed')
  const fail = () => {
    throw failure
  }
  expect(() =>
    createApp({}).use(VueFire, { firebaseApp, modules: [fixed, fail] })
  ).toThrow(failure)
  expect(unsubscribeFailed).toHaveBeenCalledOnce()
  expect(unsubscribeOwner).not.toHaveBeenCalled()
  expect(useSSRInitialState(undefined, firebaseApp)).toBe(state)
  expect(auth.tenantId).toBe('a')
  const [[notify]] = auth.onIdTokenChanged.mock.calls
  notify(alice)
  expect(useCurrentUser(undefined, owner).value).toEqual(alice)
  owner.unmount()
  expect(unsubscribeOwner).toHaveBeenCalledOnce()
  expect(unsubscribeFailed).toHaveBeenCalledOnce()
  expect(auth.tenantId).toBeNull()
})

it('keeps a fixed Auth binding until its last owner unmounts', () => {
  const { auth, firebaseApp } = mockAuth()
  const fixed = VueFireAuth({ tenantId: 'a' })
  const owners = [
    createApp({ render: () => null }),
    createApp({ render: () => null }),
  ]
  for (const app of owners) {
    fixed(firebaseApp, app)
    app.mount(document.createElement('div'))
  }
  const other = { name: 'other', options: {} } as FirebaseApp
  const supplied = VueFireAuthOptionsFromAuth({ auth: auth as unknown as Auth })
  owners[0].unmount()
  expect(auth.tenantId).toBe('a')
  expect(() => supplied(other, createApp({}))).toThrow(/tenant/i)
  owners[1].unmount()
  expect(auth.tenantId).toBeNull()
  expect(() => supplied(other, createApp({}))).not.toThrow()
})

it.each([
  { initial: 'a', changed: undefined, expected: 'a' },
  { initial: null, changed: 'b', expected: 'b' },
])(
  'preserves an app-managed tenant on unmount ($expected)',
  ({ initial, changed, expected }) => {
    const { auth, firebaseApp } = mockAuth(initial)
    const app = createApp({ render: () => null })
    VueFireAuth({ tenantId: 'a' })(firebaseApp, app)
    app.mount(document.createElement('div'))
    if (changed !== undefined) auth.tenantId = changed
    app.unmount()
    expect(auth.tenantId).toBe(expected)
  }
)

it.each(['', '   ', null, 42])(
  'rejects an invalid tenant ID (%j)',
  (tenantId) => {
    const { auth, firebaseApp } = mockAuth()
    expect(() =>
      // @ts-expect-error: the tenant ID must be a string
      VueFireAuth({ tenantId })(firebaseApp, createApp({}))
    ).toThrow(/tenantId/)
    expect(auth.onIdTokenChanged).not.toHaveBeenCalled()
  }
)

it('preserves the initial user signature and requires a tenant ID in options', () => {
  type Input = Parameters<typeof VueFireAuth>[0]
  expectTypeOf<User | null | undefined>().toMatchTypeOf<Input>()
  expectTypeOf<{ tenantId: null }>().not.toMatchTypeOf<Input>()
  expectTypeOf<{ initialUser: User }>().not.toMatchTypeOf<Input>()
  expectTypeOf<{ tenantId: string; uid: string }>().not.toMatchTypeOf<Input>()
})

it('warns that useFirebaseAuth() ignores the name', () => {
  const { auth, firebaseApp } = mockAuth()
  const app = createApp({}).use(VueFire, {
    firebaseApp,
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
