import {
  collection,
  doc,
  getDocFromServer,
  getDocsFromServer,
  getFirestore,
  onSnapshot,
  query,
  where,
  type DocumentReference,
  type DocumentSnapshot,
  type Query,
  type QuerySnapshot,
  type SnapshotListenOptions,
} from 'firebase/firestore'
import { createApp, effectScope, nextTick, ref, shallowRef, watch } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  useCollection,
  useDocument,
  VueFire,
  useSSRInitialState,
} from '../../src'
import { firebaseApp, firestore } from '../utils'

vi.mock('firebase/firestore', async (load) => ({
  ...(await load<typeof import('firebase/firestore')>()),
  onSnapshot: vi.fn(),
  getDocFromServer: vi.fn(),
  getDocsFromServer: vi.fn(),
}))

const denied = Object.assign(new Error('Denied'), { code: 'permission-denied' })
const note = { text: 'private' }
const snapshot = (fromCache: boolean, data: unknown = note) => ({
  metadata: { fromCache, hasPendingWrites: false },
  exists: () => true,
  data: () => data,
})
interface Listener {
  next: (value: unknown) => void
  error: (error: Error) => void
  options?: SnapshotListenOptions
  stop: () => void
}
let listeners: Listener[]
const app = createApp({}).use(VueFire, { firebaseApp })
let scope: ReturnType<typeof effectScope>
function bind<T>(use: () => T) {
  return app.runWithContext(() => scope.run(use)!)
}
beforeEach(() => {
  listeners = []
  scope = effectScope()
  vi.mocked(onSnapshot).mockImplementation(((
    source: DocumentReference | Query,
    ...args: unknown[]
  ) => {
    const [options, next, error] =
      args.length === 3 ? args : [undefined, ...args]
    const stop = vi.fn()
    listeners.push({ options, next, error, stop } as Listener)
    return stop
  }) as unknown as typeof onSnapshot)
})
afterEach(() => {
  scope.stop()
  vi.clearAllMocks()
})

it('keeps a late denial in the cache of the failed installation', async () => {
  const source = doc(firestore, 'notes/failed-install')
  const state = useSSRInitialState(undefined, firebaseApp, app)
  state.f[source.path] = note
  const install = () => {
    scope.run(() => useDocument(source))
    throw new Error('module failed')
  }
  expect(() =>
    createApp({}).runWithContext(() =>
      createApp({}).use(VueFire, { firebaseApp, modules: [install] })
    )
  ).toThrow('module failed')
  listeners[0].next(snapshot(false))
  await nextTick()
  listeners[0].error(denied)
  await nextTick()
  expect(state.f[source.path]).toEqual(note)
})

it('uses the owner at the first live document when starting without a source', async () => {
  const source = doc(firestore, 'notes/late-source')
  const selected = shallowRef<DocumentReference | null>(null)
  const binding = createApp({}).runWithContext(
    () => scope.run(() => useDocument(selected))!
  )
  const first = createApp({}).use(VueFire, { firebaseApp })
  const original = useSSRInitialState(undefined, firebaseApp, first)
  original.f[source.path] = note
  selected.value = source
  await nextTick()
  listeners[0].next(snapshot(false))
  await binding.promise.value

  const second = createApp({}).use(VueFire, { firebaseApp })
  const other = useSSRInitialState(undefined, firebaseApp, second)
  other.f[source.path] = note
  listeners[0].error(denied)
  expect(other.f[source.path]).toEqual(note)
  expect(original.f).not.toHaveProperty([source.path])
})

it.each(['context-free', 'scoped'])(
  'evicts only the app that started the new %s Firestore subscription',
  async (kind) => {
    const selected = shallowRef(doc(firestore, 'notes/original'))
    const next = doc(firestore, 'notes/' + kind)
    const first = createApp({}).use(VueFire, { firebaseApp })
    const context = kind === 'scoped' ? first : createApp({})
    const binding = context.runWithContext(
      () => scope.run(() => useDocument(selected))!
    )
    listeners[0].next(snapshot(false))
    await binding.promise.value
    const second = createApp({}).use(VueFire, { firebaseApp })
    const owner = kind === 'scoped' ? first : second
    const other = owner === first ? second : first
    const cache = useSSRInitialState(undefined, firebaseApp, owner).f
    const unrelated = useSSRInitialState(undefined, firebaseApp, other).f
    cache[next.path] = note
    unrelated[next.path] = note
    selected.value = next
    await nextTick()
    listeners[1].error(denied)
    await expect(binding.promise.value).rejects.toBe(denied)
    expect(cache).not.toHaveProperty([next.path])
    expect(unrelated[next.path]).toEqual(note)
  }
)

it('withholds an already denied document across rebinds until a server confirmation', async () => {
  // Confirm the last denied read on this instance regardless of test order.
  const db = getFirestore(firebaseApp, 'reopen')
  const selected = shallowRef<DocumentReference | null>(doc(db, 'notes/reopen'))
  const data = bind(() => useDocument(selected))
  listeners[0].next(snapshot(false))
  await data.promise.value
  listeners[0].error(denied)
  expect(data.value).toBeNull()
  selected.value = null
  await nextTick()
  selected.value = doc(db, 'notes/reopen')
  await nextTick()
  const seen: unknown[] = []
  watch(data, (v) => seen.push(v), { flush: 'sync' })
  listeners[1].next(snapshot(true))
  await nextTick()
  expect(seen).toEqual([])
  expect(data.value).toBeNull()
  expect(data.pending.value).toBe(true)
  expect(listeners[1].options?.includeMetadataChanges).toBe(true)
  listeners[1].next(snapshot(false))
  await data.promise.value
  expect(data.value).toEqual(note)
  expect(seen).toHaveLength(1)
  const later = bind(() => useDocument(doc(db, 'notes/reopen')))
  expect(listeners[2].options).toBeUndefined()
  listeners[2].next(snapshot(true))
  await later.promise.value
  expect(later.value).toEqual(note)
})

it('does not hydrate or republish a denied document in a fresh binding', async () => {
  const ref = doc(firestore, 'notes/remount')
  const first = bind(() => useDocument(ref))
  listeners[0].error(denied)
  await expect(first.promise.value).rejects.toBe(denied)
  first.stop()
  useSSRInitialState(undefined, firebaseApp, app).f.alias = note
  const second = bind(() => useDocument(ref, { ssrKey: 'alias' }))
  expect(second.value).toBeUndefined()
  listeners[1].next(snapshot(true))
  expect(second.value).toBeUndefined()
  listeners[1].error(denied)
  await expect(second.promise.value).rejects.toBe(denied)
  expect(second.error.value).toBe(denied)
  const other = bind(() => useDocument(doc(firestore, 'notes/other')))
  listeners[2].next(snapshot(true))
  await other.promise.value
  expect(other.value).toEqual(note)
})

it('isolates a denial by Firestore instance and leaves unrelated hydration intact', async () => {
  const source = doc(firestore, 'scoped/note')
  const deniedRead = bind(() => useDocument(source))
  listeners[0].error(denied)
  await expect(deniedRead.promise.value).rejects.toBe(denied)
  const other = doc(getFirestore(firebaseApp, 'other'), source.path)
  const allowed = bind(() => useDocument(other))
  listeners[1].next(snapshot(true))
  await expect(allowed.promise.value).resolves.toEqual(note)
  const nested = { details: { text: 'public' } }
  useSSRInitialState(undefined, firebaseApp, app).f.public = nested
  const unrelated = bind(() =>
    useDocument(doc(firestore, 'scoped/other'), { ssrKey: 'public' })
  )
  expect(unrelated.value).toEqual(nested)
  expect(unrelated.pending.value).toBe(false)
})

it('rebuilds a denied query from the first server snapshot even if only metadata changed', async () => {
  const notes = collection(firestore, 'query-notes')
  const byTeam = (n: number) => query(notes, where('team', '==', n))
  const first = bind(() => useCollection(byTeam(1)))
  listeners[0].error(denied)
  await expect(first.promise.value).rejects.toBe(denied)
  useSSRInitialState(undefined, firebaseApp, app).f.team = [note]
  const list = bind(() => useCollection(byTeam(1), { ssrKey: 'team' }))
  const row = snapshot(true)
  const added = { type: 'added', newIndex: 0, doc: row }
  listeners[1].next({
    metadata: { fromCache: true },
    docChanges: () => [added],
  })
  expect(list.value).toEqual([])
  expect(listeners[1].options?.includeMetadataChanges).toBe(true)
  const other = bind(() => useCollection(byTeam(2), { ssrKey: 'other-team' }))
  listeners[2].next({
    metadata: { fromCache: true },
    docChanges: () => [added],
  })
  await other.promise.value
  expect(other.value).toEqual([note])
  listeners[1].next({
    metadata: { fromCache: false },
    docs: [row],
    docChanges: () => [],
  })
  await list.promise.value
  expect(list.value).toEqual([note])
  listeners[1].next({
    metadata: { fromCache: false },
    docChanges: () => [{ type: 'removed', oldIndex: 0 }],
  })
  expect(list.value).toEqual([])
})

it.each([false, true])(
  'recognizes a query built from a Vue ref across converters (wrapped first: %s)',
  async (wrappedFirst) => {
    const notes = collection(firestore, 'wrapped-' + wrappedFirst)
    const make = (wrapped: boolean) =>
      query(wrapped ? ref(notes).value : notes, where('team', '==', 1))
    const original = make(wrappedFirst).withConverter({
      toFirestore: () => note,
      fromFirestore: () => note,
    })
    const first = bind(() => useCollection(original))
    listeners[0].error(denied)
    await expect(first.promise.value).rejects.toBe(denied)
    const retry = bind(() => useCollection(make(!wrappedFirst)))
    expect(listeners[1].options?.includeMetadataChanges).toBe(true)
    listeners[1].next({ metadata: { fromCache: false }, docs: [] })
    await expect(retry.promise.value).resolves.toEqual([])
  }
)

it('keeps the latest query denial until that query is confirmed', async () => {
  const list = collection(firestore, 'repeated')
  const start = () =>
    bind(() => useCollection(query(list), { ssrKey: 'repeated' }))
  const first = start()
  listeners[0].error(denied)
  await expect(first.promise.value).rejects.toBe(denied)
  const earlier = start()
  const later = start()
  listeners[2].error(denied)
  await expect(later.promise.value).rejects.toBe(denied)
  const empty = { metadata: { fromCache: false }, docs: [] }
  listeners[1].next(empty)
  await earlier.promise.value
  const retry = start()
  listeners[3].next({ metadata: { fromCache: true } })
  expect(retry.pending.value).toBe(true)
  listeners[3].next(empty)
  await expect(retry.promise.value).resolves.toEqual([])
  start()
  expect(listeners[4].options).toBeUndefined()
})

it('uses server-only one-time reads after denial', async () => {
  const ref = doc(firestore, 'single/one')
  const list = collection(firestore, 'single')
  const document = bind(() => useDocument(ref))
  const rows = bind(() => useCollection(list))
  listeners[0].error(denied)
  listeners[1].error(denied)
  await Promise.all([
    expect(document.promise.value).rejects.toBe(denied),
    expect(rows.promise.value).rejects.toBe(denied),
  ])
  vi.mocked(getDocFromServer).mockRejectedValueOnce(new Error('offline'))
  vi.mocked(getDocsFromServer).mockRejectedValueOnce(new Error('offline'))
  const retry = bind(() => useDocument(ref, { once: true }))
  const retryList = bind(() => useCollection(list, { once: true }))
  expect(getDocFromServer).toHaveBeenCalledOnce()
  expect(getDocsFromServer).toHaveBeenCalledOnce()
  await Promise.all([
    expect(retry.promise.value).rejects.toThrow('offline'),
    expect(retryList.promise.value).rejects.toThrow('offline'),
  ])
  const result = {
    ...snapshot(false),
    metadata: { fromCache: false, hasPendingWrites: true },
  }
  vi.mocked(getDocFromServer).mockResolvedValueOnce(result as DocumentSnapshot)
  vi.mocked(getDocsFromServer).mockResolvedValueOnce({
    metadata: result.metadata,
    docs: [result],
  } as unknown as QuerySnapshot)
  const restored = bind(() => useDocument(ref, { once: true }))
  const restoredList = bind(() => useCollection(list, { once: true }))
  await Promise.all([restored.promise.value, restoredList.promise.value])
  expect(restored.value).toEqual(note)
  expect(restoredList.value).toEqual([note])
})

it('keeps a later denial when an earlier read succeeds', async () => {
  const ref = doc(firestore, 'notes/race')
  const start = () => bind(() => useDocument(ref))
  const first = start()
  listeners[0].error(denied)
  await expect(first.promise.value).rejects.toBe(denied)
  const earlier = start()
  const later = start()
  listeners[2].error(denied)
  await expect(later.promise.value).rejects.toBe(denied)
  listeners[1].next(snapshot(false))
  await earlier.promise.value
  const retry = start()
  listeners[3].next(snapshot(true))
  expect(retry.value).toBeUndefined()
  expect(retry.pending.value).toBe(true)
})

it.each([
  ['unauthenticated', undefined],
  ['unavailable', note],
] as const)('handles cached data after %s', async (code, expected) => {
  const ref = doc(firestore, 'notes/' + code)
  const first = bind(() => useDocument(ref))
  const error = Object.assign(new Error(code), { code })
  listeners[0].error(error)
  await expect(first.promise.value).rejects.toBe(error)
  const retry = bind(() => useDocument(ref))
  listeners[1].next(snapshot(true))
  expect(retry.value).toEqual(expected)
})
