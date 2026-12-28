import type { Auth, User } from 'firebase/auth'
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
import { createApp, effectScope, watch } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  VueFire,
  VueFireAuthOptionsFromAuth,
  useCurrentUser,
  useDatabaseObject,
  useDocument,
  useSSRInitialState,
  useStorageFileMetadata,
  useStorageFileUrl,
  useStorageList,
} from '../../src'
import { database, firebaseApp, firestore, storage } from '../utils'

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

function setup(initialUser?: User | null) {
  let signIn!: (user: User | null) => void
  const auth = {
    app: firebaseApp,
    tenantId: null,
    onIdTokenChanged(notify: typeof signIn) {
      signIn = notify
      return () => {}
    },
  } as unknown as Auth
  const app = createApp({ render: () => null }).use(VueFire, {
    firebaseApp,
    modules: [VueFireAuthOptionsFromAuth({ auth, initialUser })],
  })
  return {
    app,
    signIn,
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

it.each([
  ['the same account gets a new token', alice, { ...alice }],
  ['the first account loads', undefined, alice],
  ['a visitor signs in', null, alice],
])('keeps loaded data when %s', async (_, before, after) => {
  const context = setup(before)
  await loadPrivate(context)
  context.signIn(after)
  expect(context.open('url').value.value).toBe('private')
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
