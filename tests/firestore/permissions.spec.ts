import {
  collection,
  doc,
  onSnapshot,
  type CollectionReference,
  type DocumentReference,
} from 'firebase/firestore'
import { createApp, effectScope, nextTick, shallowRef, watch } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  VueFire,
  useCollection,
  useDocument,
  usePendingPromises,
  useSSRInitialState,
} from '../../src'
import { firebaseApp, firestore } from '../utils'

vi.mock('firebase/firestore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('firebase/firestore')>()),
  onSnapshot: vi.fn(),
}))

interface Listener {
  next: (snapshot: unknown) => void
  deny: () => void
}
const denied = Object.assign(new Error('Denied'), { code: 'permission-denied' })
const listeners = new Map<string, Listener>()
const snapshot = (data: unknown) => ({ exists: () => true, data: () => data })

describe('Firestore access loss', () => {
  let source: DocumentReference
  let nested: DocumentReference
  let list: CollectionReference

  beforeEach(({ task }) => {
    // A denial outlives the binding, so each test needs its own paths.
    list = collection(firestore, 'profiles-' + task.id)
    source = doc(list, 'one')
    nested = doc(firestore, 'salaries/' + task.id)
    listeners.clear()
    vi.mocked(onSnapshot).mockImplementation(((
      ref: DocumentReference | CollectionReference,
      next: Listener['next'],
      onError: (error: Error) => void
    ) => {
      listeners.set(ref.path, { next, deny: () => onError(denied) })
      return () => listeners.delete(ref.path)
    }) as unknown as typeof onSnapshot)
  })

  function bind<T>(use: () => T) {
    const app = createApp({}).use(VueFire, { firebaseApp })
    const scope = effectScope()
    const state = useSSRInitialState(undefined, firebaseApp, app)
    return {
      app,
      scope,
      state,
      binding: (): T => app.runWithContext(() => scope.run(use)!),
    }
  }

  it('handles a denied read after a filter removes the default database', async () => {
    const { app, scope, state, binding } = bind(() => useDocument(source))
    const archive = { [source.path]: 'archive' }
    state.databases = { archive }
    useSSRInitialState(state, firebaseApp, app)
    try {
      const data = binding()
      listeners.get(source.path)!.deny()
      await expect(data.promise.value).rejects.toBe(denied)
      expect(data.error.value).toBe(denied)
      expect(state.f).not.toHaveProperty(source.path)
      expect(archive[source.path]).toBe('archive')
    } finally {
      scope.stop()
    }
  })

  it('clears a live document and its nested refs', async () => {
    const { scope, state, binding } = bind(() => useDocument(source))
    const data = binding()
    listeners.get(source.path)!.next(snapshot({ label: 'a', nested }))
    listeners.get(nested.path)!.next(snapshot({ amount: 1 }))
    await data.promise.value
    expect(data.value).toEqual({ label: 'a', nested: { amount: 1 } })

    listeners.get(source.path)!.deny()
    expect(data.value).toBeNull()
    expect(data.error.value).toBe(denied)
    expect(state.f).not.toHaveProperty(source.path)
    expect(listeners.has(nested.path)).toBe(false)
    scope.stop()
  })

  it('does not invalidate an independent read of the previous live document', async () => {
    const selected = shallowRef(source)
    const { app, scope, state, binding } = bind(() => useDocument(selected))
    try {
      const first = app.runWithContext(
        () => scope.run(() => useDocument(source))!
      )
      const original = listeners.get(source.path)!
      const other = app.runWithContext(
        () => scope.run(() => useDocument(nested))!
      )
      const delayed = listeners.get(nested.path)!
      const waiting = usePendingPromises(firebaseApp, app)
      const second = binding()
      listeners.get(source.path)!.next(snapshot({ label: 'initial' }))
      await second.promise.value

      state.f[nested.path] = { label: 'cached' }
      selected.value = nested
      await nextTick()
      listeners.get(nested.path)!.deny()
      await expect(second.promise.value).rejects.toBe(denied)
      expect(state.f).not.toHaveProperty(nested.path)

      original.next(snapshot({ label: 'allowed' }))
      delayed.next(snapshot({ label: 'stale' }))
      await other.promise.value
      await first.promise.value
      await expect(waiting).resolves.toEqual([
        [source.path, { label: 'allowed' }],
        [nested.path, null],
      ])
      expect(state.f).not.toHaveProperty(nested.path)
    } finally {
      scope.stop()
    }
  })

  it('clears a live collection', async () => {
    const { scope, binding } = bind(() => useCollection(list))
    const data = binding()
    listeners.get(list.path)!.next({
      docChanges: () => [
        { type: 'added', newIndex: 0, doc: snapshot({ label: 'a' }) },
      ],
    })
    await data.promise.value
    expect(data.value).toEqual([{ label: 'a' }])

    listeners.get(list.path)!.deny()
    expect(data.value).toEqual([])
    expect(data.error.value).toBe(denied)
    scope.stop()
  })

  it('does not restore an earlier read under the same SSR key after denial', async () => {
    const { app, scope, state, binding } = bind(() => useDocument(source))
    try {
      const first = binding()
      const firstListener = listeners.get(source.path)!
      const second = binding()
      firstListener.next(snapshot({ label: 'previous' }))
      await first.promise.value
      listeners.get(source.path)!.deny()
      await expect(second.promise.value).rejects.toBe(denied)
      expect(state.f).not.toHaveProperty(source.path)
      await expect(usePendingPromises(firebaseApp, app)).resolves.toEqual([])
    } finally {
      scope.stop()
    }
  })

  it('clears a hydrated document when the first read is denied', async () => {
    const { app, scope, state, binding } = bind(() => useDocument(source))
    state.f[source.path] = { label: 'previous' }
    const data = binding()
    expect(data.value).toEqual({ label: 'previous' })

    listeners.get(source.path)!.deny()
    await expect(data.promise.value).rejects.toBe(denied)
    expect(data.value).toBeNull()
    expect(data.error.value).toBe(denied)
    expect(state.f).not.toHaveProperty(source.path)
    scope.stop()
    await expect(usePendingPromises(firebaseApp, app)).resolves.toEqual([])
  })

  it('releases a waiting collection when a nested read is denied before loading', async () => {
    const other = doc(firestore, 'salaries/two')
    const { scope, state, binding } = bind(() => useCollection(list))
    state.f[list.path] = [{ nested: { amount: 1 } }]
    const data = binding()
    try {
      listeners.get(list.path)!.next({
        docChanges: () => [
          {
            type: 'added',
            newIndex: 0,
            doc: snapshot({ label: 'current', nested }),
          },
          { type: 'added', newIndex: 1, doc: snapshot({ nested: other }) },
        ],
      })
      listeners.get(nested.path)!.deny()
      await expect(data.promise.value).rejects.toBe(denied)
      expect(data.value).toEqual([])
      listeners.get(other.path)!.next(snapshot({ amount: 2 }))
      expect(data.value).toEqual([
        { label: 'current', nested: nested.path },
        { nested: { amount: 2 } },
      ])
      expect(data.error.value).toBe(denied)
      expect(state.f).not.toHaveProperty(list.path)
    } finally {
      scope.stop()
    }
  })

  it.each(['data', 'error'] as const)(
    'discards an earlier read when a sync %s watcher stops on document denial',
    async (trigger) => {
      const app = createApp({}).use(VueFire, { firebaseApp })
      const state = useSSRInitialState(undefined, firebaseApp, app)
      const firstScope = effectScope()
      const secondScope = effectScope()
      try {
        const first = app.runWithContext(
          () => firstScope.run(() => useDocument(source))!
        )
        const firstListener = listeners.get(source.path)!
        state.f[source.path] = { label: 'hydrated' }
        const second = app.runWithContext(
          () => secondScope.run(() => useDocument(source))!
        )
        watch(
          trigger === 'data' ? second : second.error,
          () => secondScope.stop(),
          { flush: 'sync' }
        )

        listeners.get(source.path)!.deny()
        await expect(second.promise.value).rejects.toBe(denied)
        expect(second.value).toBeNull()

        firstListener.next(snapshot({ label: 'previous' }))
        await first.promise.value
        expect(state.f).not.toHaveProperty(source.path)
        await expect(usePendingPromises(firebaseApp, app)).resolves.toEqual([])
      } finally {
        secondScope.stop()
        firstScope.stop()
      }
    }
  )

  it.each(['data', 'error'] as const)(
    'discards an earlier read when a sync %s watcher stops on collection denial',
    async (trigger) => {
      const app = createApp({}).use(VueFire, { firebaseApp })
      const state = useSSRInitialState(undefined, firebaseApp, app)
      const firstScope = effectScope()
      const secondScope = effectScope()
      try {
        const first = app.runWithContext(
          () => firstScope.run(() => useCollection(list))!
        )
        const firstListener = listeners.get(list.path)!
        state.f[list.path] = [{ label: 'hydrated' }]
        const second = app.runWithContext(
          () => secondScope.run(() => useCollection(list))!
        )
        watch(
          trigger === 'data' ? second : second.error,
          () => secondScope.stop(),
          { flush: 'sync' }
        )

        listeners.get(list.path)!.deny()
        await expect(second.promise.value).rejects.toBe(denied)
        expect(second.value).toEqual([])

        firstListener.next({
          docChanges: () => [
            {
              type: 'added',
              newIndex: 0,
              doc: snapshot({ label: 'previous' }),
            },
          ],
        })
        await first.promise.value
        expect(state.f).not.toHaveProperty(list.path)
        await expect(usePendingPromises(firebaseApp, app)).resolves.toEqual([])
      } finally {
        secondScope.stop()
        firstScope.stop()
      }
    }
  )

  it('keeps a stopped waiting collection cleared after a nested read is denied', async () => {
    const other = doc(firestore, 'salaries/two')
    const { app, scope, state, binding } = bind(() => useCollection(list))
    state.f[list.path] = [{ nested: { amount: 1 } }]
    const data = binding()
    watch(data.error, () => scope.stop(), { flush: 'sync' })
    try {
      listeners.get(list.path)!.next({
        docChanges: () => [
          {
            type: 'added',
            newIndex: 0,
            doc: snapshot({ label: 'current', nested }),
          },
          { type: 'added', newIndex: 1, doc: snapshot({ nested: other }) },
        ],
      })
      listeners.get(nested.path)!.deny()
      await expect(data.promise.value).rejects.toBe(denied)
      expect(data.value).toEqual([])
      expect(listeners.has(other.path)).toBe(false)
      expect(state.f).not.toHaveProperty(list.path)
      await expect(usePendingPromises(firebaseApp, app)).resolves.toEqual([])
    } finally {
      scope.stop()
    }
  })

  it('replaces only a denied nested ref with its path', async () => {
    const { scope, binding } = bind(() => useDocument(source))
    const data = binding()
    listeners.get(source.path)!.next(snapshot({ label: 'a', nested }))
    listeners.get(nested.path)!.next(snapshot({ amount: 1 }))
    await data.promise.value

    listeners.get(nested.path)!.deny()
    expect(data.value).toEqual({ label: 'a', nested: nested.path })
    expect(data.error.value).toBe(denied)
    listeners.get(source.path)!.next(snapshot({ label: 'b', nested }))
    expect(data.value).toEqual({ label: 'b', nested: nested.path })
    scope.stop()
  })
})
