import {
  getDoc,
  getDocs,
  onSnapshot,
  type DocumentReference,
  type Query,
} from 'firebase/firestore'
import { flushPromises } from '@vue/test-utils'
import { deleteApp, initializeApp } from 'firebase/app'
import { createApp, createSSRApp, nextTick, ref, shallowRef, watch } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { VueFire } from '../../src'
import { useDocument, useCollection } from '../../src/firestore'
import { clearPendingPromises, usePendingPromises } from '../../src/ssr/plugin'
import {
  _initialStatesMap,
  useSSRInitialState,
} from '../../src/ssr/initialState'
import { bindCollection, bindDocument } from '../../src/firestore/bind'
import { ops } from '../../src/firestore/useFirestoreRef'
import { mockWarn } from '../vitest-mock-warn'

vi.mock('firebase/firestore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('firebase/firestore')>()),
  getDoc: vi.fn(),
  getDocs: vi.fn(),
  onSnapshot: vi.fn(),
}))

const document = {
  type: 'document',
  path: 'users/one',
  converter: {},
  withConverter: () => document,
} as unknown as DocumentReference
const query = {} as Query
const options = { once: true }

describe('one-time Firestore bindings', () => {
  mockWarn()
  const app = createApp({})
  const firebase = initializeApp({ projectId: 'demo-vuefire' })
  beforeEach(() => {
    clearPendingPromises(firebase)
    _initialStatesMap.delete(firebase)
  })
  afterAll(() => deleteApp(firebase))

  it('settles a stopped document without caching a cancelled read', async () => {
    vi.mocked(getDoc).mockRejectedValueOnce(new Error('late failure'))
    const binding = app.runWithContext(() => useDocument(document, options))
    const promise = binding.promise.value
    const pending = usePendingPromises(firebase)
    binding.stop(true)
    expect(binding.pending.value).toBe(false)
    await expect(promise).resolves.toBeNull()
    await expect(pending).resolves.toEqual([[document.path, null]])
    await flushPromises()
    expect(binding.error.value).toBeUndefined()
    expect(binding.value).toBeNull()
    expect(useSSRInitialState(undefined, firebase).f).not.toHaveProperty(
      document.path
    )
  })

  it('explains how to key a query during SSR', async () => {
    vi.mocked(getDocs).mockResolvedValueOnce({
      docChanges: () => [],
    } as unknown as Awaited<ReturnType<typeof getDocs>>)
    const server = createSSRApp({
      setup() {
        useCollection({ type: 'query', converter: {} } as Query)
        return () => null
      },
    })
    await renderToString(server)
    expect(/Pass a unique ssrKey/).toHaveBeenWarned()
  })

  it.each(['messages', undefined])(
    'settles a stopped collection with SSR key %s',
    async (ssrKey) => {
      vi.mocked(getDocs).mockResolvedValueOnce({
        docChanges: () => [],
      } as unknown as Awaited<ReturnType<typeof getDocs>>)
      const source = { type: 'query', converter: {} } as Query
      const binding = app.runWithContext(() =>
        useCollection(source, { ...options, ssrKey })
      )
      expect(/Could not get the path/).not.toHaveBeenWarned()
      binding.stop()
      expect(binding.pending.value).toBe(false)
      await expect(binding.promise.value).resolves.toEqual([])
      await expect(usePendingPromises(firebase)).resolves.toEqual([])
      expect(useSSRInitialState(undefined, firebase).f).toEqual({})
    }
  )

  it('keeps a newer read registered when an older binding with the same key stops', async () => {
    const snapshot = {
      exists: () => true,
      data: () => ({ name: 'current' }),
    } as unknown as Awaited<ReturnType<typeof getDoc>>
    vi.mocked(getDoc)
      .mockResolvedValueOnce(snapshot)
      .mockResolvedValueOnce(snapshot)
    const bind = () => app.runWithContext(() => useDocument(document, options))
    const older = bind()
    const current = bind()
    older.stop()
    await expect(usePendingPromises(firebase)).resolves.toEqual([
      [document.path, { name: 'current' }],
    ])
    expect(useSSRInitialState(undefined, firebase).f[document.path]).toEqual({
      name: 'current',
    })
    current.stop()
  })

  it.each(['before', 'after'])(
    'hydrates the surviving read when the newer binding stops %s SSR collects promises',
    async (timing) => {
      const snapshot = {
        exists: () => true,
        data: () => ({ name: 'survivor' }),
      } as unknown as Awaited<ReturnType<typeof getDoc>>
      vi.mocked(getDoc)
        .mockResolvedValueOnce(snapshot)
        .mockResolvedValueOnce(snapshot)
      const bind = () =>
        app.runWithContext(() => useDocument(document, options))
      const older = bind()
      const newer = bind()
      const pending = timing === 'after' ? usePendingPromises(firebase) : null
      newer.stop()
      await expect(pending ?? usePendingPromises(firebase)).resolves.toEqual([
        [document.path, { name: 'survivor' }],
      ])
      expect(useSSRInitialState(undefined, firebase).f[document.path]).toEqual({
        name: 'survivor',
      })
      older.stop()
    }
  )

  it('unregisters a replacement stopped by a synchronous promise watcher', async () => {
    const snapshot = {
      exists: () => false,
    } as unknown as Awaited<ReturnType<typeof getDoc>>
    vi.mocked(getDoc)
      .mockResolvedValueOnce(snapshot)
      .mockResolvedValueOnce(snapshot)
    const source = shallowRef(document)
    const binding = app.runWithContext(() => useDocument(source, options))
    const stopWatching = watch(binding.promise, () => binding.stop(), {
      flush: 'sync',
    })
    const replacement = {
      ...document,
      path: 'users/replacement',
    } as DocumentReference
    source.value = replacement
    await nextTick()
    stopWatching()

    await expect(binding.promise.value).resolves.toBeNull()
    await expect(usePendingPromises(firebase)).resolves.toEqual([])
    expect(useSSRInitialState(undefined, firebase).f).not.toHaveProperty(
      replacement.path
    )
  })

  it('collects a new context-free document read in the replacement app', async () => {
    const snapshot = { exists: () => false } as unknown as Awaited<
      ReturnType<typeof getDoc>
    >
    vi.mocked(getDoc)
      .mockResolvedValueOnce(snapshot)
      .mockResolvedValueOnce(snapshot)
    const previous = createApp({}).use(VueFire, { firebaseApp: firebase })
    const source = shallowRef(document)
    const binding = app.runWithContext(() => useDocument(source, options))
    await expect(usePendingPromises(firebase)).resolves.toHaveLength(1)

    const current = createApp({ render: () => null }).use(VueFire, {
      firebaseApp: firebase,
    })
    current.mount(window.document.createElement('div'))
    try {
      source.value = { ...document, path: 'users/two' } as DocumentReference
      await nextTick()
      await expect(usePendingPromises(firebase)).resolves.toEqual([
        ['users/two', null],
      ])
      await expect(usePendingPromises(firebase, previous)).resolves.toEqual([])
    } finally {
      binding.stop()
      current.unmount()
    }
  })

  it('tracks the replacement read and ignores the old result', async () => {
    type Snapshot = Awaited<ReturnType<typeof getDoc>>
    let finishFirst!: (snapshot: Snapshot) => void
    let finishSecond!: (snapshot: Snapshot) => void
    vi.mocked(getDoc)
      .mockReturnValueOnce(
        new Promise((resolve) => {
          finishFirst = resolve
        })
      )
      .mockReturnValueOnce(
        new Promise((resolve) => {
          finishSecond = resolve
        })
      )
    const source = shallowRef(document)
    const binding = app.runWithContext(() => useDocument(source, options))
    const first = binding.promise.value
    source.value = { ...document, path: 'users/two' } as DocumentReference
    await nextTick()
    const pending = usePendingPromises(firebase)
    finishFirst({
      exists: () => true,
      data: () => ({ name: 'old' }),
    } as unknown as Snapshot)
    await flushPromises()
    expect(binding.pending.value).toBe(true)
    expect(binding.value).toBeUndefined()
    finishSecond({
      exists: () => true,
      data: () => ({ name: 'new' }),
    } as unknown as Snapshot)
    await expect(binding.promise.value).resolves.toEqual({ name: 'new' })
    await expect(first).resolves.toBeNull()
    await expect(pending).resolves.toEqual([['users/two', { name: 'new' }]])
    expect(binding.pending.value).toBe(false)
    expect(useSSRInitialState(undefined, firebase).f).toEqual({
      'users/two': { name: 'new' },
    })
    binding.stop()
  })

  describe.each(['converter', 'watcher'])('stopped by a %s', (by) => {
    const team = { ...document, path: 'teams/one' } as DocumentReference
    const bind = (once: boolean) =>
      app.runWithContext(() => useDocument(document, { once }))

    function stopOnTeam(binding: ReturnType<typeof bind>) {
      const stop = () => binding.stop(() => 'reset')
      if (by === 'watcher') {
        watch(binding, (value) => value?.team && stop(), { flush: 'sync' })
      }
      return {
        exists: () => true,
        data() {
          if (by === 'converter') stop()
          return { team }
        },
      }
    }

    it.each(['first', 'pending', 'later'])(
      'settles a live document in its %s snapshot',
      async (at) => {
        const listeners = new Map<string, (snapshot: unknown) => void>()
        vi.mocked(onSnapshot).mockImplementation(((
          source: DocumentReference,
          next: (snapshot: unknown) => void
        ) => {
          listeners.set(source.path, next)
          return () => listeners.delete(source.path)
        }) as unknown as typeof onSnapshot)
        const binding = bind(false)
        const promise = binding.promise.value
        const emit = listeners.get(document.path)!
        const previous = at === 'pending' ? { owner: team } : { name: 'Ada' }
        if (at !== 'first') emit({ exists: () => true, data: () => previous })

        emit(stopOnTeam(binding))

        expect(binding.value).toBe('reset')
        expect([...listeners.keys()]).toEqual([])
        await expect(promise).resolves.toEqual(
          at === 'later' ? previous : 'reset'
        )
      }
    )

    it('settles a one time read', async () => {
      const read = vi.mocked(getDoc).mockClear()
      let finish!: (snapshot: never) => void
      read.mockReturnValueOnce(
        new Promise((resolve) => {
          finish = resolve
        })
      )
      const binding = bind(true)
      finish(stopOnTeam(binding) as never)

      await expect(binding.promise.value).resolves.toBeNull()
      expect(binding.value).toBe('reset')
      expect(read).toHaveBeenCalledTimes(1)
    })
  })
})

describe('stopping one-time Firestore reads', () => {
  it.each(['success', 'failure'])(
    'ignores a late document %s',
    async (result) => {
      const target = ref()
      const resolve = vi.fn()
      const reject = vi.fn()
      const read = vi.mocked(getDoc)
      if (result === 'failure') read.mockRejectedValueOnce(new Error('late'))
      else
        read.mockResolvedValueOnce({
          exists: () => false,
        } as unknown as Awaited<ReturnType<typeof getDoc>>)

      const stop = bindDocument(target, document, ops, resolve, reject, options)
      stop(() => 'reset')
      await flushPromises()
      expect(target.value).toBe('reset')
      expect(resolve).not.toHaveBeenCalled()
      expect(reject).not.toHaveBeenCalled()
    }
  )

  it.each(['success', 'failure'])(
    'ignores a late collection %s',
    async (result) => {
      const target = ref<unknown[]>([])
      const resolve = vi.fn()
      const reject = vi.fn()
      const read = vi.mocked(getDocs)
      if (result === 'failure') read.mockRejectedValueOnce(new Error('late'))
      else
        read.mockResolvedValueOnce({
          docChanges: () => [],
        } as unknown as Awaited<ReturnType<typeof getDocs>>)

      const stop = bindCollection(target, query, ops, resolve, reject, options)
      stop(() => ['reset'])
      await flushPromises()
      expect(target.value).toEqual(['reset'])
      expect(resolve).not.toHaveBeenCalled()
      expect(reject).not.toHaveBeenCalled()
    }
  )

  it('ignores a nested read after resetting the parent', async () => {
    const target = ref()
    const resolve = vi.fn()
    const reject = vi.fn()
    vi.mocked(getDoc)
      .mockResolvedValueOnce({
        exists: () => true,
        data: () => ({ owner: document }),
      } as unknown as Awaited<ReturnType<typeof getDoc>>)
      .mockResolvedValueOnce({ exists: () => false } as unknown as Awaited<
        ReturnType<typeof getDoc>
      >)

    const stop = bindDocument(target, document, ops, resolve, reject, options)
    await Promise.resolve()
    expect(target.value.owner).toBe(document.path)
    stop(true)
    await flushPromises()
    expect(target.value).toBeNull()
    expect(resolve).not.toHaveBeenCalled()
    expect(reject).not.toHaveBeenCalled()
  })
})
