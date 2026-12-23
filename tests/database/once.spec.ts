import { get, ref as databaseRef, type DataSnapshot } from 'firebase/database'
import { flushPromises } from '@vue/test-utils'
import { createApp, nextTick, shallowRef } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  VueFire,
  useDatabaseList,
  useDatabaseObject,
  usePendingPromises,
  useSSRInitialState,
} from '../../src'
import { database, firebaseApp } from '../utils'

vi.mock('firebase/database', async (importOriginal) => ({
  ...(await importOriginal<typeof import('firebase/database')>()),
  get: vi.fn(),
}))

const options = { once: true }

describe('one-time Database bindings', () => {
  const first = databaseRef(database, 'users/first')
  const second = databaseRef(database, 'users/second')
  const reads = new Map<string, (snapshot: DataSnapshot) => void>()

  beforeEach(() => {
    reads.clear()
    vi.mocked(get).mockImplementation(
      ({ ref }) =>
        new Promise((resolve) => {
          reads.set(ref.key!, resolve)
        })
    )
  })

  async function finish(key: string) {
    const child = { key, exists: () => true, val: () => ({ owner: key }) }
    reads.get(key)!({
      ...child,
      forEach: (add: (snapshot: unknown) => void) => add(child),
    } as unknown as DataSnapshot)
    await flushPromises()
  }

  it.each(['context-free', 'scoped'])(
    'collects a new %s Database read in the correct app after replacement',
    async (kind) => {
      const previous = createApp({}).use(VueFire, { firebaseApp })
      const context = kind === 'scoped' ? previous : createApp({})
      const source = shallowRef(first)
      const binding = context.runWithContext(() =>
        useDatabaseObject(source, options)
      )
      await finish('first')
      await expect(usePendingPromises(firebaseApp)).resolves.toHaveLength(1)

      const current = createApp({}).use(VueFire, { firebaseApp })
      source.value = second
      await nextTick()
      await finish('second')
      const owner = kind === 'scoped' ? previous : current
      const other = owner === previous ? current : previous
      await expect(usePendingPromises(firebaseApp, owner)).resolves.toEqual([
        [second.toString(), { owner: 'second' }],
      ])
      await expect(usePendingPromises(firebaseApp, other)).resolves.toEqual([])
      binding.stop()
    }
  )

  it('discards earlier SSR results if a replacement read loses access', async () => {
    const app = createApp({}).use(VueFire, { firebaseApp })
    const source = shallowRef<typeof first | null>(null)
    const settings = { once: true, ssrKey: 'profile' }
    const [earlier, replacement] = app.runWithContext(
      () =>
        [
          useDatabaseObject(first, settings),
          useDatabaseObject(source, settings),
        ] as const
    )
    const error = new Error('Permission denied')
    let reject!: (reason: Error) => void
    vi.mocked(get).mockImplementationOnce(
      () =>
        new Promise((_resolve, fail) => {
          reject = fail
        })
    )
    source.value = second
    await nextTick()
    await finish('first')
    await earlier.promise.value
    reject(error)
    await expect(replacement.promise.value).rejects.toBe(error)
    expect(
      useSSRInitialState(undefined, firebaseApp, app).r
    ).not.toHaveProperty('profile')
    await expect(usePendingPromises(firebaseApp, app)).resolves.toEqual([])
  })

  it.each(['object', 'list'])(
    'ignores an older %s read that finishes last',
    async (kind) => {
      const app = createApp({}).use(VueFire, { firebaseApp })
      const source = shallowRef(first)
      const binding = app.runWithContext(() =>
        kind === 'list'
          ? useDatabaseList(source, options)
          : useDatabaseObject(source, options)
      )
      const older = binding.promise.value
      source.value = second
      await nextTick()
      await finish('second')
      await finish('first')

      const expected = { owner: 'second' }
      expect(binding.value).toEqual(kind === 'list' ? [expected] : expected)
      await expect(older).resolves.toEqual(kind === 'list' ? [] : null)
      const state = useSSRInitialState(undefined, firebaseApp, app)
      expect(Object.keys(state.r)).toEqual([second.toString()])
      await expect(usePendingPromises(firebaseApp, app)).resolves.toHaveLength(
        1
      )
    }
  )

  it.each(['object', 'list'])(
    'does not publish a %s read after it stopped',
    async (kind) => {
      const app = createApp({}).use(VueFire, { firebaseApp })
      const binding = app.runWithContext(() =>
        kind === 'list'
          ? useDatabaseList(first, options)
          : useDatabaseObject(first, options)
      )
      const empty = kind === 'list' ? [] : null
      binding.stop(true)
      await finish('first')
      expect(binding.value).toEqual(empty)
      await expect(binding.promise.value).resolves.toEqual(empty)
      expect(useSSRInitialState(undefined, firebaseApp, app).r).toEqual({})
    }
  )
})
