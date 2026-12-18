import {
  collection,
  doc,
  getDocFromServer,
  getDocs,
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
import {
  createApp,
  defineComponent,
  effectScope,
  nextTick,
  shallowRef,
  watch,
} from 'vue'
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  useCollection,
  useDocument,
  VueFire,
  VueFireFirestoreOptionsAPI,
  useSSRInitialState,
} from '../../src'
import { firebaseApp, firestore } from '../utils'
import { firestoreUnbinds } from '../../src/firestore/unbind'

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
  const fallback = { text: 'reset' }
  const reset = vi.fn(() => fallback)
  bind(() => useDocument(source, { target, reset }))
  stop()
  expect(target.value).toEqual(fallback)
  expect(reset).toHaveBeenCalledOnce()
  expect(listeners[1].stop).toHaveBeenCalledOnce()
})

it.each([firestore, getFirestore(firebaseApp, 'other')])(
  'withholds retained parent hydration after a separate child denial',
  async (db) => {
    const parents = collection(
      firestore,
      db === firestore ? 'retained' : 'cross-db'
    )
    const child = doc(
      db,
      db === firestore ? 'children/private' : 'children/foreign'
    )
    const first = bind(() => useCollection(parents))
    const row = snapshot(false, { items: [child] })
    const batch = {
      docChanges: () => [{ type: 'added', newIndex: 0, doc: row }],
    }
    listeners[0].next(batch)
    listeners[1].next(snapshot(false))
    await first.promise.value
    first.stop()
    const state = useSSRInitialState(undefined, firebaseApp, app)
    expect(state.f[parents.path]).toEqual([{ items: [note] }])
    const separate = bind(() => useDocument(child))
    listeners[2].error(denied)
    await expect(separate.promise.value).rejects.toBe(denied)
    const target = shallowRef(first.value)
    const reopened = bind(() => useCollection(parents, { target }))
    expect(target.value).toEqual([])
    expect(reopened.value).toEqual([])
    expect(reopened.pending.value).toBe(true)
    listeners[3].next(batch)
    listeners[4].next(snapshot(true))
    await expect(reopened.promise.value).resolves.toEqual([
      { items: [child.path] },
    ])
    listeners[4].error(denied)
    expect(reopened.error.value).toBe(denied)
    expect(reopened.value).toEqual([{ items: [child.path] }])
  }
)

it('switches nested listeners when only the Firestore instance changes', async () => {
  const a = doc(firestore, 'children/shared')
  const b = doc(getFirestore(firebaseApp, 'other'), a.path)
  const parent = bind(() => useDocument(doc(firestore, 'parents/switch')))
  listeners[0].next(snapshot(false, { child: a }))
  listeners[1].next(snapshot(false))
  await parent.promise.value
  expect(parent.value).toEqual({ child: note })
  listeners[0].next(snapshot(false, { child: b }))
  expect(listeners[1].stop).toHaveBeenCalledOnce()
  expect(parent.value).toEqual({ child: b.path })
  listeners[2].next(snapshot(false, { text: 'other' }))
  expect(parent.value).toEqual({ child: { text: 'other' } })
})

it('preserves hydration when switching sources before the first live snapshot', async () => {
  const source = doc(firestore, 'switch/hydrated')
  const selected = shallowRef(source)
  const state = useSSRInitialState(undefined, firebaseApp, app)
  state.f[source.path] = note
  const data = bind(() => useDocument(selected))
  expect(data.pending.value).toBe(false)
  const previous = data.promise.value
  selected.value = doc(firestore, 'switch/next')
  await nextTick()
  await expect(previous).resolves.toBeNull()
  expect(state.f[source.path]).toEqual(note)
})

it('resolves with the first rows when publication synchronously stops a live collection', async () => {
  const rows = bind(() => useCollection(collection(firestore, 'published')))
  const stop = watch(rows, () => rows.stop(false), { flush: 'sync' })
  listeners[0].next({
    docChanges: () => [{ type: 'added', newIndex: 0, doc: snapshot(false) }],
  })
  stop()
  expect(listeners[0].stop).toHaveBeenCalledOnce()
  expect(rows.value).toEqual([note])
  await expect(rows.promise.value).resolves.toEqual([note])
})

it('resolves with the first document when publication synchronously stops a live read', async () => {
  const data = bind(() => useDocument(doc(firestore, 'published/one')))
  const stop = watch(data, () => data.stop(false), { flush: 'sync' })
  listeners[0].next(snapshot(false))
  stop()
  expect(listeners[0].stop).toHaveBeenCalledOnce()
  expect(data.value).toEqual(note)
  await expect(data.promise.value).resolves.toEqual(note)
})

it.each([false, true])(
  'does not resolve a stopped read with a reset value (once: %s)',
  async (once) => {
    const batch = {
      docChanges: () => [{ type: 'added', newIndex: 0, doc: snapshot(false) }],
    }
    if (once)
      vi.mocked(getDocs).mockResolvedValueOnce(
        batch as unknown as QuerySnapshot
      )
    const rows = bind(() =>
      useCollection(collection(firestore, 'reset'), { once })
    )
    const fallback = [{ text: 'reset' }]
    const stop = watch(rows, () => rows.stop(() => fallback), { flush: 'sync' })
    if (!once) listeners[0].next(batch)
    await expect(rows.promise.value).resolves.toEqual([])
    stop()
    expect(rows.value).toEqual(fallback)
  }
)

it.each(['document', 'child', 'collection'])(
  'does not subscribe to nested refs after stopping a %s during publication',
  async (kind) => {
    const child = doc(firestore, 'stopped/child')
    const parent = doc(firestore, 'stopped/parent')
    const data = bind(() =>
      kind === 'collection'
        ? useCollection(collection(firestore, 'stopped'), { wait: false })
        : useDocument(parent)
    )
    if (kind === 'child') listeners[0].next(snapshot(false, { child }))
    const stop = watch(
      () => data.value,
      () => data.stop(true),
      { deep: true, flush: 'sync' }
    )
    const row = snapshot(false, { ref: doc(firestore, 'stopped/nested') })
    if (kind === 'collection') {
      listeners[0].next({
        docChanges: () => [{ type: 'added', newIndex: 0, doc: row }],
      })
    } else listeners.at(-1)!.next(row)
    stop()
    expect(listeners).toHaveLength(kind === 'child' ? 2 : 1)
    expect(data.value).toEqual(kind === 'collection' ? [] : null)
    await data.promise.value
  }
)

it.each(['document', 'collection'])(
  'keeps the first %s result separate from a synchronously hydrated replacement',
  async (kind) => {
    const list = kind === 'collection'
    const wrapper = mount(
      defineComponent({
        template: '<div />',
        data: () => ({ item: null as unknown }),
      }),
      {
        global: {
          plugins: [
            [VueFire, { firebaseApp, modules: [VueFireFirestoreOptionsAPI()] }],
          ],
        },
      }
    )
    const { vm } = wrapper
    const bindItem = (path: string) =>
      list
        ? vm.$firestoreBind('item', collection(firestore, path))
        : vm.$firestoreBind('item', doc(firestore, path + '/item'))
    const other = { text: 'replacement' }
    const replacement = list ? [other] : other
    useSSRInitialState(undefined, firebaseApp, vm.$.appContext.app).f[
      list ? 'replacement' : 'replacement/item'
    ] = replacement
    const original = bindItem('original')
    const stop = watch(
      () => vm.item,
      (value) => {
        if (
          Array.isArray(value)
            ? value[0]?.text === note.text
            : (value as typeof note)?.text === note.text
        )
          void bindItem('replacement')
      },
      { flush: 'sync' }
    )
    if (list)
      listeners[0].next({
        docChanges: () => [
          { type: 'added', newIndex: 0, doc: snapshot(false) },
        ],
      })
    else listeners[0].next(snapshot(false))
    stop()
    expect(vm.item).toEqual(replacement)
    await expect(original).resolves.toEqual(list ? [note] : note)
    wrapper.unmount()
  }
)

it('settles stopped or replaced live reads awaiting server confirmation', async () => {
  const source = doc(firestore, 'cancel/one')
  const list = collection(firestore, 'cancel')
  const first = bind(() => useDocument(source))
  const rows = bind(() => useCollection(list))
  listeners[0].error(denied)
  listeners[1].error(denied)
  await expect(first.promise.value).rejects.toBe(denied)
  await expect(rows.promise.value).rejects.toBe(denied)
  const selected = shallowRef<DocumentReference | null>(source)
  const retry = bind(() => useDocument(selected))
  const retryRows = bind(() => useCollection(list))
  listeners[2].next(snapshot(true))
  listeners[3].next({ metadata: { fromCache: true } })
  const pending = retry.promise.value
  selected.value = null
  retryRows.stop()
  await nextTick()
  await expect(pending).resolves.toBeNull()
  await expect(retryRows.promise.value).resolves.toEqual([])
  expect(listeners[2].stop).toHaveBeenCalledOnce()
  expect(listeners[3].stop).toHaveBeenCalledOnce()
  const again = bind(() => useDocument(source))
  listeners[4].next(snapshot(true))
  again.stop()
  await expect(again.promise.value).resolves.toBeNull()
  expect(again.pending.value).toBe(false)
})

it.each(['unbind', 'replace', 'hydrate', 'destroy', 'retain', 'reset-bind'])(
  'honours a synchronous Options API %s on clear',
  async (action) => {
    const blocked = doc(firestore, 'options/' + action)
    const other = doc(firestore, 'options/other')
    let initial = note
    if (action === 'replace') {
      const parent = bind(() =>
        useDocument<typeof note>(doc(firestore, 'options/parent'))
      )
      listeners[0].next(snapshot(false, { text: 'retained', child: blocked }))
      listeners[1].next(snapshot(false))
      await parent.promise.value
      initial = parent.value!
      parent.stop()
      listeners = []
    }
    const first = bind(() => useDocument(blocked))
    listeners[0].error(denied)
    await expect(first.promise.value).rejects.toBe(denied)
    const wrapper = mount(
      defineComponent({
        template: '<div />',
        data: () => ({ item: initial as typeof note | null }),
      }),
      {
        global: {
          plugins: [
            [VueFire, { firebaseApp, modules: [VueFireFirestoreOptionsAPI()] }],
          ],
        },
      }
    )
    const { vm } = wrapper
    const fallback = { text: 'fallback' }
    const reset = vi.fn(() => {
      if (action === 'reset-bind') {
        void vm.$firestoreBind('item', other)
        vm.$firestoreUnbind('item', false)
      }
      return fallback
    })
    if (['hydrate', 'replace', 'retain', 'reset-bind'].includes(action)) {
      useSSRInitialState(undefined, firebaseApp, vm.$.appContext.app).f[
        other.path
      ] = { text: 'initial' }
    }
    const stop = watch(
      () => vm.item,
      (value) => {
        if (action === 'hydrate' ? value?.text !== 'initial' : value !== null)
          return
        if (action === 'destroy') {
          // Component teardown invokes the handler directly. The app and
          // its global scope can outlive this component.
          firestoreUnbinds.get(vm)!.item()
        } else if (action === 'retain') {
          vm.$firestoreUnbind('item', reset)
          void vm.$firestoreBind('item', other)
          vm.$firestoreUnbind('item', false)
        } else if (action === 'replace') {
          void vm.$firestoreBind('item', other)
        } else {
          vm.$firestoreUnbind('item', reset)
        }
      },
      { flush: 'sync' }
    )
    await expect(
      vm.$firestoreBind(
        'item',
        action === 'hydrate' ? other : blocked,
        action === 'destroy' ? { reset } : {}
      )
    ).resolves.toBeNull()
    stop()
    expect(listeners.at(-1)!.stop).toHaveBeenCalledOnce()
    if (action === 'replace') {
      expect(vm.$firestoreRefs.item).toBe(other)
      expect(vm.item).toEqual({ text: 'initial' })
      listeners[1].next(snapshot(false))
      expect(vm.item).toEqual(note)
      vm.$firestoreUnbind('item')
      expect(listeners[1].stop).toHaveBeenCalledOnce()
    } else if (action === 'retain' || action === 'reset-bind') {
      expect(reset).toHaveBeenCalledTimes(action === 'retain' ? 0 : 1)
      expect(vm.item).toEqual({ text: 'initial' })
      expect(listeners[1].stop).toHaveBeenCalledOnce()
    } else {
      expect(reset).toHaveBeenCalledOnce()
      expect(vm.item).toEqual(fallback)
    }
    expect(vm.$firestoreRefs.item).toBeUndefined()
    wrapper.unmount()
  }
)

it('keeps replacement rows when a wait:false collection is replaced during hydration', async () => {
  const first = collection(firestore, 'first-list')
  const second = collection(firestore, 'second-list')
  const wrapper = mount(
    defineComponent({
      template: '<div />',
      data: () => ({ items: [] as { text: string }[] }),
    }),
    {
      global: {
        plugins: [
          [VueFire, { firebaseApp, modules: [VueFireFirestoreOptionsAPI()] }],
        ],
      },
    }
  )
  const { vm } = wrapper
  const state = useSSRInitialState(undefined, firebaseApp, vm.$.appContext.app)
  state.f[first.path] = [{ text: 'first' }]
  state.f[second.path] = [{ text: 'second' }]
  const stop = watch(
    () => vm.items,
    (rows) => {
      if (rows[0]?.text === 'first') void vm.$firestoreBind('items', second)
    },
    { flush: 'sync' }
  )
  await expect(
    vm.$firestoreBind('items', first, { wait: false })
  ).resolves.toEqual([])
  expect(vm.items).toEqual([{ text: 'second' }])
  expect(vm.$firestoreRefs.items).toBe(second)
  expect(listeners).toHaveLength(1)
  stop()
  wrapper.unmount()
  expect(listeners[0].stop).toHaveBeenCalledOnce()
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
