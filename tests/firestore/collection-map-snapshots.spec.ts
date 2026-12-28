import { collection, onSnapshot } from 'firebase/firestore'
import { createApp, effectScope, ref, watch } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useCollectionMap, useSSRInitialState, VueFire } from '../../src'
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
