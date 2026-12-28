import { collection, doc, getDocs, onSnapshot } from 'firebase/firestore'
import { createApp, effectScope, isReactive, ref, shallowRef, watch } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  useCollection,
  useCollectionMap,
  usePendingPromises,
  useSSRInitialState,
  VueFire,
} from '../../src'
import { firebaseApp, firestore } from '../utils'
import { mockWarn } from '../vitest-mock-warn'

vi.mock('firebase/firestore', async (load) => ({
  ...(await load<typeof import('firebase/firestore')>()),
  getDocs: vi.fn(),
  onSnapshot: vi.fn(),
}))

mockWarn()

let next: (snapshot: unknown) => void
let fail: (error: Error) => void
const listeners = new Map<string, typeof next>()
const app = createApp({}).use(VueFire, { firebaseApp })
let scope: ReturnType<typeof effectScope>

beforeEach(() => {
  scope = effectScope()
  listeners.clear()
  vi.mocked(onSnapshot).mockImplementation(((
    source: { path: string },
    onNext: typeof next,
    onError: typeof fail
  ) => {
    next = onNext
    fail = onError
    listeners.set(source.path, onNext)
    return () => listeners.delete(source.path)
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

const added = (id: string, newIndex: number, data: () => object) => ({
  type: 'added',
  oldIndex: -1,
  newIndex,
  doc: { id, data },
})

const bind = (path: string, options?: { wait?: boolean; once?: boolean }) =>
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

it.each([
  [true, true],
  [false, true],
  [true, false],
  [false, false],
])(
  'collects the visible map when a watcher stops the first publication (wait: %s, reset: %s)',
  async (wait, reset) => {
    const path = 'reset-' + wait + reset
    const data = bind(path, { wait })
    const pending = usePendingPromises(firebaseApp, app)
    watch(
      data,
      (map) => {
        if (map.a) data.stop(reset)
      },
      { flush: 'sync' }
    )

    emit(['added', 'a', 'private', -1, 0])

    expect(data.value).toEqual(reset ? {} : { a: { text: 'private' } })
    await expect(data.promise.value).resolves.toBe(data.value)
    expect(new Map(await pending).get(path + '//map')).toBe(data.value)
  }
)

it('does not collect a prefilled target on cancellation before the first read', async () => {
  const target = shallowRef({ old: { text: 'private' } })
  const data = app.runWithContext(
    () =>
      scope.run(() =>
        useCollectionMap(collection(firestore, 'cancel'), { target })
      )!
  )
  const pending = usePendingPromises(firebaseApp, app)
  data.stop()
  await expect(data.promise.value).resolves.toEqual({})
  expect(new Map(await pending).get('cancel//map')).toEqual({})
  expect(target.value.old.text).toBe('private')
})

describe.each([true, false])('stopped by a converter (wait: %s)', (wait) => {
  it.each([true, false])(
    'settles the first live read and its collector on stop (map: %s)',
    async (map) => {
      const path = `stop-first-${wait}-${map}`
      const source = collection(firestore, path)
      const data = app.runWithContext(
        () =>
          scope.run(() =>
            map
              ? useCollectionMap(source, { wait })
              : useCollection(source, { wait })
          )!
      )
      const first = data.promise.value
      const pending = usePendingPromises(firebaseApp, app)
      next({
        metadata: { fromCache: false },
        docChanges: () => [
          added('a', 0, () => {
            data.stop(true)
            return { text: 'private' }
          }),
        ],
      })
      await expect(first).resolves.toEqual(map ? {} : [])
      expect(new Map(await pending).get(map ? path + '//map' : path)).toBe(
        data.value
      )
      expect(data.value).toEqual(map ? {} : [])
    }
  )

  it.each([true, false])(
    'does not publish the running snapshot (first: %s)',
    async (first) => {
      const path = `stopped-${wait}-${first}`
      const data = bind(path, { wait })
      if (!first) {
        emit()
        await data.promise.value
      }
      const team = doc(firestore, 'teams/one')
      const offset = first ? 0 : 1
      if (!first) emit(['added', 'old', 'old', -1, 0])
      const seen: unknown[] = []
      watch(data, (map) => seen.push(map), { flush: 'sync' })
      const read = vi.fn(() => ({ team }))

      listeners.get(path)!({
        metadata: { fromCache: false },
        docChanges: () => [
          added('a', offset, () => ({ team })),
          added('b', offset + 1, () => {
            data.stop(() => 'reset')
            return { team: doc(firestore, 'teams/two') }
          }),
          added('c', offset + 2, read),
        ],
      })

      expect(data.value).toBe('reset')
      expect(seen).toEqual(['reset'])
      expect(read).not.toHaveBeenCalled()
      expect([...listeners.keys()]).toEqual([])
      const state = useSSRInitialState(undefined, firebaseApp, app)
      expect(Object.keys(state.f[path + '//map'] ?? {})).not.toContain('a')
    }
  )

  it('does not publish a one time read', async () => {
    vi.mocked(getDocs).mockResolvedValueOnce({
      docChanges: () => [
        added('a', 0, () => {
          data.stop(true)
          return { text: 'private' }
        }),
      ],
    } as never)
    const data = bind('stopped-once-' + wait, { wait, once: true })
    await expect(data.promise.value).resolves.toEqual({})
    expect(data.value).toEqual({})
  })

  it('keeps the rows when a nested converter stops it', async () => {
    const path = 'stopped-nested-' + wait
    const author = doc(firestore, 'users/ada')
    const data = bind(path, { wait })
    listeners.get(path)!({
      metadata: { fromCache: false },
      docChanges: () => [added('a', 0, () => ({ author }))],
    })
    const emitAuthor = listeners.get(author.path)!
    emitAuthor({ exists: () => true, data: () => ({ name: 'Ada' }) })
    await data.promise.value

    emitAuthor({
      exists: () => true,
      data: () => {
        data.stop()
        return { name: 'stale', team: doc(firestore, 'teams/one') }
      },
    })

    expect(data.value).toEqual({ a: { author: { name: 'Ada' } } })
    expect([...listeners.keys()]).toEqual([])
  })

  it('does not bind new nested refs once a watcher stops it', async () => {
    const path = 'stopped-watcher-' + wait
    const author = doc(firestore, 'users/ada')
    const data = bind(path, { wait })
    listeners.get(path)!({
      metadata: { fromCache: false },
      docChanges: () => [added('a', 0, () => ({ author }))],
    })
    const emitAuthor = listeners.get(author.path)!
    emitAuthor({ exists: () => true, data: () => ({ name: 'Ada' }) })
    await data.promise.value
    watch(data, () => data.stop(), { deep: true, flush: 'sync' })

    emitAuthor({
      exists: () => true,
      data: () => ({ team: doc(firestore, 'teams/one') }),
    })

    expect([...listeners.keys()]).toEqual([])
  })
})

describe.each([true, false])('a throwing converter (wait: %s)', (wait) => {
  const error = new Error('Invalid document')
  const throws = () => {
    throw error
  }

  function deliver(path: string, ...changes: object[]) {
    try {
      listeners.get(path)?.({
        metadata: { fromCache: false },
        docChanges: () => changes,
      })
    } catch {
      // the SDK calls back from a timer, so later snapshots still arrive
    }
  }

  it.each([
    ['added', 'new', -1],
    ['modified', 'a', 0],
  ])('never shows data under a wrong ID (%s)', async (type, id, oldIndex) => {
    const path = `throwing-${type}-${wait}`
    const author = doc(firestore, 'users/ada')
    const data = bind(path, { wait })
    deliver(
      path,
      added('a', 0, () => ({ author }))
    )
    listeners.get(author.path)!({
      exists: () => true,
      data: () => ({ name: 'Ada' }),
    })
    await data.promise.value

    deliver(
      path,
      { type, oldIndex, newIndex: 0, doc: { id, data: throws } },
      added('b', 1, () => ({ text: 'b' }))
    )
    deliver(
      path,
      added('c', 2, () => ({ text: 'c' }))
    )
    deliver(path, {
      type: 'modified',
      oldIndex: 1,
      newIndex: 1,
      doc: { id: 'b', data: () => ({ text: 'changed' }) },
    })

    expect(data.value).toEqual({ a: { author: { name: 'Ada' } } })
    expect(data.error.value).toBe(error)
    expect([...listeners.keys()]).toEqual([])
  })

  it('rejects the first snapshot', async () => {
    const path = 'throwing-first-' + wait
    const data = bind(path, { wait })
    deliver(
      path,
      added('a', 0, () => ({ text: 'a' })),
      added('b', 1, throws)
    )

    await expect(data.promise.value).rejects.toBe(error)
    expect(data.pending.value).toBe(false)
    expect(data.value).toEqual({})
  })
})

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
