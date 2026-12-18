import {
  collection,
  doc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  onSnapshot,
  query,
  where,
  type DocumentReference,
  type DocumentSnapshot,
  type Query,
  type QuerySnapshot,
  type SnapshotListenOptions,
} from 'firebase/firestore'
import { createApp, effectScope, nextTick, shallowRef, watch } from 'vue'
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
  getDocs: vi.fn(),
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

it('withholds an already denied document across rebinds until a server confirmation', async () => {
  const selected = shallowRef<DocumentReference | null>(
    doc(firestore, 'notes/reopen')
  )
  const data = bind(() => useDocument(selected))
  listeners[0].next(snapshot(false))
  await data.promise.value
  listeners[0].error(denied)
  expect(data.value).toBeNull()
  selected.value = null
  await nextTick()
  selected.value = doc(firestore, 'notes/reopen')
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
  const later = bind(() => useDocument(doc(firestore, 'notes/reopen')))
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
  expect(second.value).toBeNull()
  listeners[1].next(snapshot(true))
  expect(second.value).toBeNull()
  listeners[1].error(denied)
  await expect(second.promise.value).rejects.toBe(denied)
  expect(second.error.value).toBe(denied)
  const other = bind(() => useDocument(doc(firestore, 'notes/other')))
  listeners[2].next(snapshot(true))
  await other.promise.value
  expect(other.value).toEqual(note)
})

it('rebuilds a denied query from the first server snapshot even if only metadata changed', async () => {
  const notes = collection(firestore, 'query-notes')
  const byTeam = (n: number) => query(notes, where('team', '==', n))
  const first = bind(() => useCollection(byTeam(1)))
  listeners[0].error(denied)
  await expect(first.promise.value).rejects.toBe(denied)
  const list = bind(() => useCollection(byTeam(1)))
  const row = snapshot(true)
  const added = { type: 'added', newIndex: 0, doc: row }
  listeners[1].next({
    metadata: { fromCache: true },
    docChanges: () => [added],
  })
  expect(list.value).toEqual([])
  expect(listeners[1].options?.includeMetadataChanges).toBe(true)
  const other = bind(() => useCollection(byTeam(2)))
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

it('protects nested references without blocking their readable parent', async () => {
  const child = doc(firestore, 'nested/child')
  const first = bind(() => useDocument(child))
  listeners[0].error(denied)
  await expect(first.promise.value).rejects.toBe(denied)
  const parent = bind(() => useDocument(doc(firestore, 'nested/parent')))
  listeners[1].next(snapshot(true, { child }))
  listeners[2].next(snapshot(true))
  expect(parent.value).toEqual({ child: child.path })
  listeners[2].next(snapshot(false))
  await parent.promise.value
  expect(parent.value).toEqual({ child: note })
})

it('publishes readable rows while a denied child waits for the server', async () => {
  const child = doc(firestore, 'nested/blocked')
  const first = bind(() => useDocument(child))
  listeners[0].error(denied)
  await expect(first.promise.value).rejects.toBe(denied)
  const list = bind(() => useCollection(collection(firestore, 'parents')))
  listeners[1].next({
    docChanges: () => [
      { type: 'added', newIndex: 0, doc: snapshot(true, { child }) },
    ],
  })
  listeners[2].next(snapshot(true))
  expect(list.value).toEqual([{ child: child.path }])
  await list.promise.value
  listeners[2].next(snapshot(false))
  expect(list.value).toEqual([{ child: note }])
})

it('keeps cached rows on an offline one-time read of a denied child', async () => {
  const child = doc(firestore, 'nested/once')
  const first = bind(() => useDocument(child))
  listeners[0].error(denied)
  await expect(first.promise.value).rejects.toBe(denied)
  const offline = Object.assign(new Error('offline'), { code: 'unavailable' })
  vi.mocked(getDocFromServer).mockRejectedValueOnce(offline)
  vi.mocked(getDocs).mockResolvedValueOnce({
    docChanges: () => [
      { type: 'added', newIndex: 0, doc: snapshot(true, { child }) },
    ],
  } as unknown as QuerySnapshot)
  const list = bind(() =>
    useCollection(collection(firestore, 'parents'), { once: true })
  )
  await expect(list.promise.value).rejects.toBe(offline)
  expect(list.value).toEqual([{ child: child.path }])
})

it('honours a synchronous stop when clearing data on rebind', async () => {
  const blocked = doc(firestore, 'notes/blocked')
  const selected = shallowRef(blocked)
  const data = bind(() => useDocument(selected))
  listeners[0].error(denied)
  await expect(data.promise.value).rejects.toBe(denied)
  selected.value = doc(firestore, 'notes/readable')
  await nextTick()
  listeners[1].next(snapshot(true))
  await data.promise.value
  expect(data.value).toEqual(note)
  watch(data, () => data.stop(), { flush: 'sync' })
  selected.value = blocked
  await nextTick()
  expect(data.value).toBeNull()
  expect(listeners[2].stop).toHaveBeenCalledOnce()
})

it('honours scope disposal while clearing an external target on mount', async () => {
  const source = doc(firestore, 'notes/external')
  const first = bind(() => useDocument(source))
  listeners[0].error(denied)
  await expect(first.promise.value).rejects.toBe(denied)
  const target = shallowRef<typeof note | null>(note)
  const stop = watch(target, () => scope.stop(), { flush: 'sync' })
  bind(() => useDocument(source, { target }))
  stop()
  expect(target.value).toBeNull()
  expect(listeners[1].stop).toHaveBeenCalledOnce()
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
  expect(retry.value).toBeNull()
  expect(retry.pending.value).toBe(true)
})

it.each([
  ['unauthenticated', null],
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
