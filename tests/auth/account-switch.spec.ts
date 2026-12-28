import { initializeAuth, type Auth, type User } from 'firebase/auth'
import {
  onValue,
  ref as databaseRef,
  type DataSnapshot,
} from 'firebase/database'
import { doc, getFirestore, onSnapshot } from 'firebase/firestore'
import {
  getDownloadURL,
  getMetadata,
  list,
  ref as storageRef,
  type FullMetadata,
} from 'firebase/storage'
import { computed, createApp, effectScope, watch } from 'vue'
import { afterEach, beforeEach, expect, it, onTestFinished, vi } from 'vitest'
import {
  VueFire,
  VueFireAuth,
  VueFireAuthOptionsFromAuth,
  useCurrentUser,
  useDatabaseObject,
  useDocument,
  usePendingPromises,
  useSSRInitialState,
  useStorageFileMetadata,
  useStorageFileUrl,
  useStorageList,
} from '../../src'
import { database, firebaseApp, firestore, storage } from '../utils'

vi.mock('firebase/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('firebase/auth')>()),
  initializeAuth: vi.fn(),
}))
vi.mock('firebase/storage', async (importOriginal) => ({
  ...(await importOriginal<typeof import('firebase/storage')>()),
  getDownloadURL: vi.fn(),
  getMetadata: vi.fn(),
  list: vi.fn(),
}))
vi.mock('firebase/firestore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('firebase/firestore')>()),
  onSnapshot: vi.fn(),
}))
vi.mock('firebase/database', async (importOriginal) => ({
  ...(await importOriginal<typeof import('firebase/database')>()),
  onValue: vi.fn(),
}))

const alice = { uid: 'alice' } as User
const bob = { uid: 'bob' } as User
const file = storageRef(storage, 'reports/salary.pdf')
const never = new Promise<never>(() => {})

const loaded = Promise.resolve()

const bindings = {
  url: {
    use: () => useStorageFileUrl(file).url,
    load: (wait = loaded) =>
      vi.mocked(getDownloadURL).mockReturnValueOnce(wait.then(() => 'private')),
    empty: undefined,
  },
  metadata: {
    use: () => useStorageFileMetadata(file).metadata,
    load: (wait = loaded) =>
      vi
        .mocked(getMetadata)
        .mockReturnValueOnce(
          wait.then(() => ({ name: 'private' }) as FullMetadata)
        ),
    empty: undefined,
  },
  list: {
    use: () => useStorageList(file).items,
    load: (wait = loaded) =>
      vi
        .mocked(list)
        .mockReturnValueOnce(
          wait.then(() => ({ items: [file], prefixes: [] }))
        ),
    empty: [],
  },
  document: {
    use: () => useDocument(doc(firestore, 'reports/salary')),
    load: (wait = loaded) =>
      vi.mocked(onSnapshot).mockImplementationOnce(((
        _source: unknown,
        next: (snapshot: unknown) => void
      ) => {
        wait.then(() =>
          next({ exists: () => true, data: () => ({ name: 'private' }) })
        )
        return () => {}
      }) as unknown as typeof onSnapshot),
    empty: undefined,
  },
  database: {
    use: () => useDatabaseObject(databaseRef(database, 'reports/salary')),
    load: (wait = loaded) =>
      vi.mocked(onValue).mockImplementationOnce((_source, next) => {
        const snapshot = { exists: () => true, val: () => 'private' }
        wait.then(() => next(snapshot as DataSnapshot))
        return () => {}
      }),
    empty: undefined,
  },
}
type Kind = keyof typeof bindings
const kinds = Object.keys(bindings) as Kind[]

const scopes: ReturnType<typeof effectScope>[] = []
beforeEach(() => {
  vi.mocked(getDownloadURL).mockReturnValue(never)
  vi.mocked(getMetadata).mockReturnValue(never)
  vi.mocked(list).mockReturnValue(never)
  vi.mocked(onSnapshot).mockReturnValue(() => {})
  vi.mocked(onValue).mockReturnValue(() => {})
})
afterEach(() => {
  scopes.splice(0).forEach((scope) => scope.stop())
  vi.resetAllMocks()
})

function mockAuth() {
  const listeners = new Set<(user: User | null) => void>()
  const auth = {
    app: firebaseApp,
    tenantId: null,
    onIdTokenChanged(notify: (user: User | null) => void) {
      listeners.add(notify)
      return () => listeners.delete(notify)
    },
  } as unknown as Auth
  return {
    auth,
    signIn(user: User | null) {
      for (const notify of listeners) notify(user)
    },
  }
}

function setup(initialUser?: User | null, auth = mockAuth()) {
  const app = createApp({ render: () => null }).use(VueFire, {
    firebaseApp,
    modules: [VueFireAuthOptionsFromAuth({ auth: auth.auth, initialUser })],
  })
  return {
    app,
    signIn: auth.signIn,
    open(kind: Kind) {
      const scope = effectScope()
      scopes.push(scope)
      const value = app.runWithContext(
        () => scope.run(() => bindings[kind].use() as { value: unknown })!
      )
      return { scope, value }
    },
  }
}
const flush = () => new Promise((resolve) => setTimeout(resolve))

async function loadPrivate(
  { open }: ReturnType<typeof setup>,
  kind: Kind = 'url'
) {
  bindings[kind].load()
  const { scope, value } = open(kind)
  await flush()
  expect(value.value).not.toEqual(bindings[kind].empty)
  scope.stop()
}

it.each(kinds)('hides the previous account from a new %s', async (kind) => {
  const context = setup()
  context.signIn(alice)
  await loadPrivate(context, kind)
  context.signIn(null)
  context.signIn(bob)
  expect(context.open(kind).value.value).toEqual(bindings[kind].empty)
})

it.each(kinds)('hides a late %s of the previous account', async (kind) => {
  let respond!: () => void
  const { signIn, open } = setup(alice)
  const wait = new Promise<void>((resolve) => (respond = resolve))
  bindings[kind].load(wait)
  const first = open(kind)
  signIn(bob)
  respond()
  await flush()
  expect(first.value.value).not.toEqual(bindings[kind].empty)
  expect(open(kind).value.value).toEqual(bindings[kind].empty)
})

it.each([false, true])(
  'isolates pending reads across accounts (already collecting: %s)',
  async (collecting) => {
    const { app, signIn, open } = setup(alice)
    let finish!: (value: string) => void
    vi.mocked(getDownloadURL).mockReturnValueOnce(
      new Promise<string>((resolve) => (finish = resolve))
    )
    open('url')
    const collect = () => usePendingPromises(firebaseApp, app)
    const pending = collecting && collect()
    signIn(bob)
    const after = collect()
    await expect(after).resolves.toEqual([])
    if (pending)
      await expect(pending).resolves.toEqual([[file.toString(), null]])
    finish('private')
  }
)

it.each(['url', 'metadata'] as const)(
  'keeps a new %s after a delayed missing-object response from the old account',
  async (kind) => {
    const context = setup(alice)
    let missing!: () => void
    const stale = new Promise<never>((_, reject) => {
      missing = () => reject({ code: 'storage/object-not-found' })
    })
    if (kind === 'url') vi.mocked(getDownloadURL).mockReturnValueOnce(stale)
    else vi.mocked(getMetadata).mockReturnValueOnce(stale)
    context.open(kind)
    context.signIn(bob)
    await loadPrivate(context, kind)
    missing()
    await flush()
    expect(context.open(kind).value.value).toEqual(
      kind === 'url' ? 'private' : { name: 'private' }
    )
  }
)

it.each(['url', 'document', 'database'] as const)(
  'keeps the new %s cache after a late denial for the old account',
  async (kind) => {
    const context = setup(alice)
    let deny!: () => void
    if (kind === 'url') {
      vi.mocked(getDownloadURL).mockReturnValueOnce(
        new Promise<never>((_, reject) => {
          deny = () => reject({ code: 'storage/unauthorized' })
        })
      )
    } else if (kind === 'document') {
      vi.mocked(onSnapshot).mockImplementationOnce(((
        _source: unknown,
        _next: unknown,
        fail: (error: unknown) => void
      ) => {
        deny = () => fail({ code: 'permission-denied' })
        return () => {}
      }) as unknown as typeof onSnapshot)
    } else {
      vi.mocked(onValue).mockImplementationOnce((_source, _next, fail) => {
        deny = () => {
          if (typeof fail === 'function')
            fail(
              Object.assign(new Error('denied'), { code: 'PERMISSION_DENIED' })
            )
        }
        return () => {}
      })
    }
    const old = context.open(kind)
    context.signIn(bob)
    await loadPrivate(context, kind)
    const state = useSSRInitialState(undefined, firebaseApp, context.app)
    const cached = () =>
      kind === 'document'
        ? state.f['reports/salary']
        : kind === 'url'
          ? state.s[file.toString()]
          : state.r[databaseRef(database, 'reports/salary').toString()]
    const fresh = cached()
    expect(fresh).toBeDefined()
    deny()
    await flush()
    expect(old.value.value).toBeNull()
    // Firestore still requires server confirmation after a denial.
    expect(cached()).toBe(fresh)
  }
)

it.each([
  ['the same account gets a new token', alice, { ...alice }],
  ['the same account has no tenant', alice, { ...alice, tenantId: null }],
  ['the first account loads', undefined, alice],
  ['a visitor signs in', null, alice],
])('keeps loaded data when %s', async (_, before, after) => {
  const context = setup(before)
  await loadPrivate(context)
  context.signIn(after)
  expect(context.open('url').value.value).toBe('private')
})

it('does not hydrate a user with the same UID from another tenant', async () => {
  const context = setup({ ...alice, tenantId: 'tenant-a' })
  await loadPrivate(context)
  context.signIn({ ...alice, tenantId: 'tenant-b' })
  expect(context.open('url').value.value).toBeUndefined()
})

it.each([false, true])(
  'rejects a foreign tenant payload (Auth already loaded: %s)',
  (loaded) => {
    const auth = mockAuth()
    vi.mocked(initializeAuth).mockReturnValueOnce(auth.auth)
    const app = createApp({ render: () => null })
    const key = file.toString()
    const state = useSSRInitialState(undefined, firebaseApp, app)
    state.s[key] = 'before-auth'

    app.use(VueFire, {
      firebaseApp,
      modules: [
        VueFireAuth({
          tenantId: 'tenant-a',
          initialUser: { ...alice, tenantId: 'tenant-b' },
        }),
      ],
    })
    app.mount(document.createElement('div'))
    onTestFinished(() => app.unmount())
    expect(useCurrentUser(undefined, app).value).toBeNull()
    expect(state.s[key]).toBeUndefined()

    // Nuxt can install the payload after installing its client Auth module.
    if (loaded) auth.signIn({ ...alice, tenantId: 'tenant-a' })
    const hydrated = useSSRInitialState(
      { f: {}, r: {}, s: { [key]: 'after-auth' }, u: {} },
      firebaseApp,
      app
    )
    expect(hydrated.s[key]).toBeUndefined()
  }
)

it('discards data on sign-out even when the persisted SDK user was filtered out', async () => {
  const auth = mockAuth()
  vi.mocked(initializeAuth).mockReturnValueOnce(auth.auth)
  const app = createApp({ render: () => null }).use(VueFire, {
    firebaseApp,
    modules: [VueFireAuth({ tenantId: 'tenant-a' })],
  })
  app.mount(document.createElement('div'))
  onTestFinished(() => app.unmount())
  auth.signIn({ ...alice, tenantId: 'tenant-b' })
  expect(useCurrentUser(undefined, app).value).toBeNull()
  const state = useSSRInitialState(undefined, firebaseApp, app)
  state.s[file.toString()] = 'private'
  auth.signIn(null)
  expect(state.s[file.toString()]).toBeUndefined()
})

it.each([false, true])(
  'discards a late payload after an account change (first account confirmed: %s)',
  (confirmed) => {
    const { app, signIn } = setup(alice)
    if (confirmed) signIn(alice)
    signIn(bob)
    const state = useSSRInitialState(
      { f: {}, r: {}, s: { old: 'private' }, u: {} },
      firebaseApp,
      app
    )
    expect(state.s.old).toBeUndefined()
  }
)

it('accepts an explicit replacement after the initial payload was installed', () => {
  const { app, signIn } = setup(alice)
  useSSRInitialState(
    { f: {}, r: {}, s: { url: 'old' }, u: {} },
    firebaseApp,
    app
  )
  signIn(bob)
  const state = useSSRInitialState(
    { f: {}, r: {}, s: { url: 'new' }, u: {} },
    firebaseApp,
    app
  )
  expect(state.s.url).toBe('new')
})

it.each([
  ['another account', bob, undefined],
  ['no account', null, undefined],
  ['the same account', alice, 'private'],
])('hydrates server data until %s loads', (_, user, expected) => {
  const { app, signIn, open } = setup(alice)
  const state = useSSRInitialState(undefined, firebaseApp, app)
  state.s[file.toString()] = 'private'
  expect(open('url').value.value).toBe('private')
  signIn(user)
  expect(open('url').value.value).toBe(expected)
})

it('clears the data before a watcher of the user runs', async () => {
  const context = setup(alice)
  await loadPrivate(context)
  const seen: unknown[] = []
  const stop = watch(
    useCurrentUser(undefined, context.app),
    () => seen.push(context.open('url').value.value),
    { flush: 'sync' }
  )
  context.signIn(bob)
  stop()
  expect(seen).toEqual([undefined])
})

it('clears all apps sharing Auth before the first user watcher runs', async () => {
  const auth = mockAuth()
  const first = setup(undefined, auth)
  first.app.mount(document.createElement('div'))
  onTestFinished(() => first.app.unmount())
  auth.signIn(alice)

  const second = setup(undefined, auth)
  second.app.mount(document.createElement('div'))
  onTestFinished(() => second.app.unmount())
  await loadPrivate(second)

  const key = file.toString()
  const seen: unknown[] = []
  const stop = watch(
    useCurrentUser(undefined, first.app),
    () => {
      const state = useSSRInitialState(undefined, firebaseApp)
      seen.push(state.s[key])
      state.s[key] = 'new'
    },
    { flush: 'sync' }
  )
  auth.signIn(bob)
  stop()
  expect(seen).toEqual([undefined])
  expect(second.open('url').value.value).toBe('new')
})

it('publishes the new user to every shared Auth peer before watchers run', async () => {
  const auth = mockAuth()
  const first = setup(undefined, auth)
  const second = setup(undefined, auth)
  first.app.mount(document.createElement('div'))
  second.app.mount(document.createElement('div'))
  onTestFinished(() => {
    second.app.unmount()
    first.app.unmount()
  })
  auth.signIn(alice)

  const firstUser = useCurrentUser(undefined, first.app)
  const secondUser = useCurrentUser(undefined, second.app)
  const aliasUser = useCurrentUser(firebaseApp.name)
  const peerUid = computed(() => secondUser.value?.uid)
  const aliasUid = computed(() => aliasUser.value?.uid)
  expect([peerUid.value, aliasUid.value]).toEqual([alice.uid, alice.uid])

  let respond!: () => void
  const wait = new Promise<void>((resolve) => (respond = resolve))
  let pending!: ReturnType<typeof usePendingPromises>
  const observed: Record<string, (string | undefined)[]> = {}
  const observe = (name: string) => {
    observed[name] = [firstUser.value?.uid, peerUid.value, aliasUid.value]
  }
  const stopFirst = watch(
    firstUser,
    () => {
      observe('first')
      vi.mocked(getDownloadURL).mockReturnValueOnce(wait.then(() => 'new'))
      second.open('url')
      pending = usePendingPromises(firebaseApp, second.app)
    },
    { flush: 'sync' }
  )
  const stopSecond = watch(secondUser, () => observe('second'), {
    flush: 'sync',
  })
  auth.signIn(bob)
  stopFirst()
  stopSecond()
  expect(observed).toEqual({
    first: [bob.uid, bob.uid, bob.uid],
    second: [bob.uid, bob.uid, bob.uid],
  })

  respond()
  await expect(pending).resolves.toEqual([[file.toString(), 'new']])
  expect(second.open('url').value.value).toBe('new')
})

it('keeps local user ref assignments reactive and scoped to one app', () => {
  const auth = mockAuth()
  const mount = () => {
    const { app } = setup(alice, auth)
    app.mount(document.createElement('div'))
    onTestFinished(() => app.unmount())
    return useCurrentUser(undefined, app)
  }
  const first = mount()
  const second = mount()
  const changed = vi.fn()
  const stop = watch(first, changed, { flush: 'sync' })
  onTestFinished(stop)
  first.value = bob
  first.value = bob
  expect(changed).toHaveBeenCalledOnce()
  expect(first.value).toEqual(bob)
  expect(second.value).toEqual(alice)
})

it('keeps initial users independent and stops updating a ref on unmount', () => {
  const auth = mockAuth()
  const first = setup(alice, auth)
  const second = setup(bob, auth)
  first.app.mount(document.createElement('div'))
  second.app.mount(document.createElement('div'))
  onTestFinished(() => first.app.unmount())
  const firstUser = useCurrentUser(undefined, first.app)
  const secondUser = useCurrentUser(undefined, second.app)
  expect(firstUser.value).toEqual(alice)
  expect(secondUser.value).toEqual(bob)

  auth.signIn(alice)
  expect(secondUser.value).toEqual(alice)
  second.app.unmount()
  auth.signIn(bob)
  expect(firstUser.value).toEqual(bob)
  expect(secondUser.value).toEqual(alice)
  expect(useCurrentUser(firebaseApp.name)).toBe(firstUser)
})

it('clears named Firestore databases and keeps the cache usable', async () => {
  const { app, signIn } = setup(alice)
  const state = useSSRInitialState(undefined, firebaseApp, app)
  const source = doc(getFirestore(firebaseApp, 'reports'), 'reports/salary')
  const open = () => {
    const scope = effectScope()
    scopes.push(scope)
    return app.runWithContext(() => scope.run(() => useDocument(source))!)
  }
  bindings.document.load()
  open()
  await flush()
  expect(open().value).toEqual({ name: 'private' })
  signIn(bob)
  expect(open().value).toBeUndefined()
  state.f['reports/salary'] = 'new'
  expect(state.f).toEqual({ 'reports/salary': 'new' })
})

it('clears data loaded outside of components after a second app unmounts', () => {
  const { app, signIn } = setup(alice)
  app.mount(document.createElement('div'))
  const second = createApp({ render: () => null }).use(VueFire, { firebaseApp })
  second.mount(document.createElement('div'))
  second.unmount()
  const state = useSSRInitialState(undefined, firebaseApp)
  expect(state).not.toBe(useSSRInitialState(undefined, firebaseApp, app))
  state.s[file.toString()] = 'private'
  signIn(bob)
  expect(state.s).toEqual({})
  app.unmount()
})
