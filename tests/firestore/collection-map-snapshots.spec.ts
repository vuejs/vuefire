import { collection, onSnapshot } from 'firebase/firestore'
import { createApp, effectScope, isReactive, ref, shallowRef, watch } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  useCollectionMap,
  usePendingPromises,
  useSSRInitialState,
  VueFire,
} from '../../src'
import { firebaseApp, firestore } from '../utils'
import { mockWarn } from '../vitest-mock-warn'

vi.mock('firebase/firestore', async (load) => ({
  ...(await load<typeof import('firebase/firestore')>()),
  onSnapshot: vi.fn(),
}))

mockWarn()

let next: (snapshot: unknown) => void
let fail: (error: Error) => void
const app = createApp({}).use(VueFire, { firebaseApp })
let scope: ReturnType<typeof effectScope>

beforeEach(() => {
  scope = effectScope()
  vi.mocked(onSnapshot).mockImplementation(((
    _source: unknown,
    onNext: typeof next,
    onError: typeof fail
  ) => {
    next = onNext
    fail = onError
    return () => {}
  }) as unknown as typeof onSnapshot)
})
afterEach(() => {
  scope.stop()
})

type Change = [
  type: 'added' | 'modified' | 'removed',
  id: string,
  text: string,
  oldIndex: number,
  newIndex: number,
]

function emit(...changes: Change[]) {
  next({
    metadata: { fromCache: false },
    docChanges: () =>
      changes.map(([type, id, text, oldIndex, newIndex]) => ({
        type,
        oldIndex,
        newIndex,
        doc: { id, data: () => ({ text }) },
      })),
  })
}

const bind = (path: string, options?: { wait?: boolean }) =>
  app.runWithContext(
    () =>
      scope.run(() => useCollectionMap(collection(firestore, path), options))!
  )

it.each([true, false])(
  'publishes a batch of changes at once (wait: %s)',
  async (wait) => {
    const data = bind('batches-' + wait, { wait })
    emit(['added', 'a', 'a', -1, 0], ['added', 'b', 'b', -1, 1])
    await data.promise.value
    const seen: object[] = []
    watch(data, (map) => seen.push(map), { flush: 'sync' })

    emit(['removed', 'a', 'a', 0, -1], ['modified', 'b', 'changed', 0, 0])

    expect(seen).toEqual([{ b: { text: 'changed' } }])

    // metadata only
    emit()
    expect(seen).toHaveLength(1)
  }
)

it.each([true, false])(
  'keeps IDs and reactive rows in a custom target (shallow: %s)',
  async (shallow) => {
    const target = shallow ? shallowRef({}) : ref({})
    const data = app.runWithContext(
      () =>
        scope.run(() =>
          useCollectionMap(collection(firestore, 'ids-' + shallow), { target })
        )!
    )
    emit(['added', 'hasOwnProperty', 'present', -1, 0])
    await data.promise.value
    expect(data.value.hasOwnProperty).toEqual({ text: 'present' })
    expect(isReactive(data.value.hasOwnProperty)).toBe(true)
    emit(['removed', 'hasOwnProperty', 'present', 0, -1])
    expect(data.value.hasOwnProperty).toBeUndefined()
  }
)

it('hydrates reactive documents and restores the default non-enumerable ID', () => {
  const state = useSSRInitialState(undefined, firebaseApp, app)
  state.f['hydrated//map'] = { hasOwnProperty: { text: 'server' } }
  const data = bind('hydrated')
  const id: string = 'hasOwnProperty'
  const row = data.value[id]!
  expect(row.id).toBe('hasOwnProperty')
  expect(Object.keys(row)).toEqual(['text'])
  expect(isReactive(row)).toBe(true)
})

it('marks collection maps for Nuxt without serializing the marker', async () => {
  const data = bind('flags')
  emit(['added', '__v_raw', 'raw', -1, 0])
  await data.promise.value
  expect(
    Object.getOwnPropertyDescriptor(
      data.value,
      Symbol.for('vuefire:collection-map')
    )
  ).toMatchObject({ enumerable: false, value: true })
  expect(JSON.parse(JSON.stringify(data.value))).toEqual({
    __v_raw: { text: 'raw' },
  })
})

it('respects a custom converter that omits IDs during hydration', () => {
  const state = useSSRInitialState(undefined, firebaseApp, app)
  state.f['converted//map'] = { a: { text: 'server' } }
  const source = collection(firestore, 'converted').withConverter({
    toFirestore: () => ({}),
    fromFirestore: (snapshot) => ({ text: snapshot.data().text }),
  })
  const data = app.runWithContext(
    () => scope.run(() => useCollectionMap(source))!
  )
  expect(data.value.a).not.toHaveProperty('id')
})

it('hydrates primitive values returned by a custom converter', () => {
  const state = useSSRInitialState(undefined, firebaseApp, app)
  state.f['scores//map'] = { a: 0, b: 2 }
  const source = collection(firestore, 'scores').withConverter({
    toFirestore: () => ({}),
    fromFirestore: (snapshot) => Number(snapshot.data().score),
  })
  const data = app.runWithContext(
    () => scope.run(() => useCollectionMap(source))!
  )
  expect(data.value).toEqual({ a: 0, b: 2 })
})

it('hydrates a null SSR entry as an empty map', () => {
  const state = useSSRInitialState(undefined, firebaseApp, app)
  state.f['empty//map'] = null
  const data = bind('empty')
  expect(data.value).toEqual({})
  expect(data.pending.value).toBe(false)
})

it('does not hydrate another binding with a removed document', async () => {
  const data = bind('removed')
  emit(['added', 'a', 'first', -1, 0])
  await data.promise.value
  emit(['removed', 'a', 'first', 0, -1])
  emit(['added', 'b', 'second', -1, 0])
  const sibling = bind('removed')
  expect(sibling.value).toEqual({ b: { text: 'second' } })
  sibling.stop()
  data.stop()
  expect(bind('removed').value).toEqual({ b: { text: 'second' } })
})

it('collects the current map after a document is removed', async () => {
  const data = bind('collected')
  emit(['added', 'a', 'first', -1, 0])
  await data.promise.value
  emit(['removed', 'a', 'first', 0, -1])
  const entries = await usePendingPromises(firebaseApp, app)
  expect(new Map(entries).get('collected//map')).toEqual({})
})

it('collects the latest map when two snapshots arrive before the first read settles', async () => {
  const data = bind('consecutive')
  const pending = usePendingPromises(firebaseApp, app)
  emit(['added', 'a', 'first', -1, 0])
  emit(['modified', 'a', 'second', 0, 0])

  await expect(data.promise.value).resolves.toEqual({ a: { text: 'first' } })
  const entries = new Map(await pending)
  expect(entries.get('consecutive//map')).toEqual({ a: { text: 'second' } })
  const state = useSSRInitialState(undefined, firebaseApp, app)
  expect(state.f['consecutive//map']).toBe(data.value)
})

it.each([true, false])(
  'collects the reset map when a watcher stops the first publication (wait: %s)',
  async (wait) => {
    const path = 'reset-' + wait
    const data = bind(path, { wait })
    const pending = usePendingPromises(firebaseApp, app)
    watch(
      data,
      (map) => {
        if (map.a) data.stop(true)
      },
      { flush: 'sync' }
    )

    emit(['added', 'a', 'private', -1, 0])

    expect(data.value).toEqual({})
    await expect(data.promise.value).resolves.toBe(data.value)
    expect(new Map(await pending).get(path + '//map')).toBe(data.value)
  }
)

it('keeps the last document of a repeated ID', async () => {
  const data = bind('duplicates')
  emit(['added', 'same', 'first', -1, 0], ['added', 'same', 'last', -1, 1])
  await data.promise.value

  expect(data.value).toEqual({ same: { text: 'last' } })
  expect('several documents have the ID "same"').toHaveBeenWarned()

  emit(['removed', 'same', 'last', 1, -1])
  expect(data.value).toEqual({ same: { text: 'first' } })
})

it('clears the data when access is denied', async () => {
  const state = useSSRInitialState(undefined, firebaseApp, app)
  state.f['denied//map'] = { a: { text: 'private' } }
  const data = bind('denied')
  expect(data.value).toEqual({ a: { text: 'private' } })
  expect(Object.getPrototypeOf(data.value)).toBeNull()
  emit(['added', 'a', 'private', -1, 0])
  await data.promise.value

  const denied = Object.assign(new Error('Denied'), {
    code: 'permission-denied',
  })
  fail(denied)

  expect(data.value).toEqual({})
  expect(Object.getPrototypeOf(data.value)).toBeNull()
  expect(data.error.value).toBe(denied)
  expect(state.f).not.toHaveProperty('denied//map')
})

it('keeps a user target untouched until the first snapshot', () => {
  const target = ref({ old: true })
  app.runWithContext(() =>
    scope.run(() =>
      useCollectionMap(collection(firestore, 'target'), {
        target: target as never,
      })
    )
  )
  expect(target.value).toEqual({ old: true })
})
