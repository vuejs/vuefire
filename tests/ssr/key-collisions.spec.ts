import { limitToFirst, query as databaseQuery, ref } from 'firebase/database'
import { collection, doc, limit, query } from 'firebase/firestore'
import { createApp, ref as vueRef, ssrContextKey } from 'vue'
import { afterEach, expect, it, vi } from 'vitest'
import {
  VueFire,
  firestoreDefaultConverter,
  useCollection,
  useDatabaseList,
  useDatabaseObject,
  useDocument,
  useFirestore,
  usePendingPromises,
  useSSRInitialState,
} from '../../src'
import { database, firebaseApp, firestore } from '../utils'
import { mockWarn } from '../vitest-mock-warn'

const read = vi.hoisted(() => vi.fn())
vi.mock('firebase/database', async (load) => ({
  ...(await load<typeof import('firebase/database')>()),
  get: read,
}))
vi.mock('firebase/firestore', async (load) => ({
  ...(await load<typeof import('firebase/firestore')>()),
  getDoc: read,
  getDocs: read,
}))

mockWarn()
const collision = /different data sources.*ssrKey/
const profile = { name: 'second' }
const snapshot = {
  exists: () => true,
  data: () => ({ ...profile }),
  val: () => ({ ...profile }),
  docChanges: () => [],
  forEach: vi.fn(),
}
read.mockResolvedValue(snapshot)
afterEach(() => {
  vi.unstubAllEnvs()
})

function server() {
  return createApp({}).use(VueFire, { firebaseApp }).provide(ssrContextKey, {})
}

for (const product of ['f', 'r'] as const) {
  const bind = (id: string, ssrKey: string) =>
    product === 'f'
      ? useDocument(doc(firestore, 'users', id), { ssrKey })
      : useDatabaseObject(ref(database, 'users/' + id), { ssrKey })

  it.each([
    { shared: true, deniedFirst: false },
    { shared: true, deniedFirst: true },
    { shared: false, deniedFirst: false },
    { shared: false, deniedFirst: true },
  ])(
    product +
      ' hydrates after denial (shared: $shared, denial first: $deniedFirst)',
    async ({ shared, deniedFirst }) => {
      const app = server()
      const state = useSSRInitialState(undefined, firebaseApp, app)[product]
      const first = Promise.withResolvers<never>()
      const second = Promise.withResolvers<typeof snapshot>()
      read
        .mockReturnValueOnce(first.promise)
        .mockReturnValueOnce(second.promise)
      const denied = app.runWithContext(() => bind('first', 'profile'))
      const key = shared ? 'profile' : 'second'
      const accepted = app.runWithContext(() => bind('second', key))
      const error = Object.assign(new Error('Permission denied'), {
        code: 'permission-denied',
      })
      if (!deniedFirst) {
        second.resolve(snapshot)
        await accepted.promise.value
        expect(state[key]).toEqual(profile)
      }
      first.reject(error)
      await expect(denied.promise.value).rejects.toBe(error)
      if (deniedFirst) second.resolve(snapshot)
      await accepted.promise.value
      expect(accepted.value).toEqual(profile)
      expect(denied.value).toBeNull()
      expect(state).toEqual(shared && !deniedFirst ? {} : { [key]: profile })
      expect(collision).toHaveBeenWarnedTimes(shared ? 1 : 0)
    }
  )
}

it('keeps the same path in another database hydrated after a denial', async () => {
  const app = server()
  const rejected = Promise.withResolvers<never>()
  read.mockResolvedValueOnce(snapshot).mockReturnValueOnce(rejected.promise)
  const archive = app.runWithContext(() =>
    doc(useFirestore({ databaseId: 'archive' }), 'users/a')
  )
  const [accepted, denied] = app.runWithContext(() => [
    useDocument(vueRef(archive)),
    useDocument(doc(firestore, 'users/a')),
  ])
  await accepted.promise.value
  const error = { code: 'permission-denied' }
  rejected.reject(error)
  await expect(denied.promise.value).rejects.toBe(error)
  await usePendingPromises(firebaseApp, app)
  const client = createApp({}).use(VueFire, { firebaseApp })
  const state = useSSRInitialState(undefined, firebaseApp, app)
  useSSRInitialState(state, firebaseApp, client)
  const hydrated = client.runWithContext(() =>
    useDocument(vueRef(archive), { once: true })
  )
  expect(hydrated.value).toEqual(profile)
  await hydrated.promise.value
  expect(collision).not.toHaveBeenWarned()
})

it('distinguishes query constraints and ignores equivalent queries and other products', async () => {
  const app = server()
  const users = collection(firestore, 'users')
  const list = ref(database, 'users')
  app.runWithContext(() => {
    for (const count of [1, 1, 2]) {
      useCollection(query(users, limit(count)), { ssrKey: 'users' })
      useDatabaseList(databaseQuery(list, limitToFirst(count)), {
        ssrKey: 'users',
      })
    }
  })
  await usePendingPromises(firebaseApp, app)
  expect(collision).toHaveBeenWarnedTimes(2)
})

it('compares the converters applied to the same document', async () => {
  const app = server()
  const user = doc(firestore, 'users/a')
  const converter = { ...firestoreDefaultConverter }
  app.runWithContext(() => {
    useDocument(user, { converter })
    useDocument(user.withConverter(converter))
    useDocument(user, { converter: { ...converter } })
  })
  await usePendingPromises(firebaseApp, app)
  expect(collision).toHaveBeenWarnedTimes(1)
})

it('recognizes equivalent sources inside deep Vue refs', async () => {
  const app = server()
  const user = doc(firestore, 'users/a')
  const users = query(collection(firestore, 'users'), limit(1))
  const list = databaseQuery(ref(database, 'users'), limitToFirst(1))
  app.runWithContext(() => {
    useDocument(user)
    useDocument(vueRef(user))
    useCollection(users, { ssrKey: 'users' })
    useCollection(vueRef(users), { ssrKey: 'users' })
    useDatabaseList(list, { ssrKey: 'users' })
    useDatabaseList(vueRef(list), { ssrKey: 'users' })
  })
  await usePendingPromises(firebaseApp, app)
  expect(collision).not.toHaveBeenWarned()
})

it('keeps requests, stopped bindings and client reads separate', async () => {
  const app = server()
  const other = server()
  const client = createApp({}).use(VueFire, { firebaseApp })
  const bind = (id: string) =>
    useDocument(doc(firestore, 'users', id), { once: true, ssrKey: 'user' })
  app.runWithContext(() => {
    bind('stopped').stop()
    bind('a')
    bind('a')
  })
  other.runWithContext(() => bind('b'))
  client.runWithContext(() => {
    bind('a')
    bind('b')
  })
  for (const scope of [app, other, client])
    await usePendingPromises(firebaseApp, scope)
  expect(collision).not.toHaveBeenWarned()
})

it('does not warn in production', async () => {
  vi.stubEnv('NODE_ENV', 'production')
  const app = server()
  app.runWithContext(() => {
    useDocument(doc(firestore, 'users/a'), { ssrKey: 'user' })
    useDocument(doc(firestore, 'users/b'), { ssrKey: 'user' })
  })
  await usePendingPromises(firebaseApp, app)
  expect(collision).not.toHaveBeenWarned()
})
