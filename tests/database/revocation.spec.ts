import {
  ref as databaseRef,
  onValue,
  type DataSnapshot,
} from 'firebase/database'
import { createApp, effectScope, nextTick, shallowRef, watch } from 'vue'
import { expect, it, vi } from 'vitest'
import {
  VueFire,
  useDatabaseObject,
  usePendingPromises,
  useSSRInitialState,
} from '../../src'
import { database, firebaseApp } from '../utils'
import { clearInitialState } from '../../src/ssr/plugin'

vi.mock('firebase/database', async (importOriginal) => ({
  ...(await importOriginal<typeof import('firebase/database')>()),
  onValue: vi.fn(),
}))

it.each(['cached', 'collecting', 'uncollected'])(
  'evicts %s data on revocation of a live listener that survived an account change',
  async (phase) => {
    const source = databaseRef(database, 'shared')
    const app = createApp({}).use(VueFire, { firebaseApp })
    const state = useSSRInitialState(undefined, firebaseApp, app)
    const scope = effectScope()
    const open = () =>
      app.runWithContext(() => scope.run(() => useDatabaseObject(source))!)
    let revoke!: () => void
    let finish!: () => void
    vi.mocked(onValue)
      .mockImplementationOnce((_source, next, cancel) => {
        if (typeof cancel !== 'function') throw new Error('Missing cancel')
        revoke = () => cancel(new Error('Permission denied'))
        next({ exists: () => true, val: () => 'first' } as DataSnapshot)
        return vi.fn()
      })
      .mockImplementationOnce((_source, next) => {
        finish = () =>
          next({ exists: () => true, val: () => 'second' } as DataSnapshot)
        if (phase === 'cached') finish()
        return vi.fn()
      })
    try {
      const live = open()
      await live.promise.value
      clearInitialState(app)
      const current = open()
      if (phase === 'cached') {
        await current.promise.value
        current.stop()
        expect(state.r[source.toString()]).toMatchObject({ $value: 'second' })
      }
      const waiting =
        phase === 'collecting' && usePendingPromises(firebaseApp, app)
      revoke()
      if (waiting)
        await expect(waiting).resolves.toEqual([[source.toString(), null]])
      expect(live.value).toBeNull()
      expect(state.r[source.toString()]).toBeUndefined()
      if (phase !== 'cached') {
        finish()
        await current.promise.value
        expect(state.r[source.toString()]).toMatchObject({ $value: 'second' })
      }
      await expect(usePendingPromises(firebaseApp, app)).resolves.toEqual(
        phase === 'uncollected' ? [[source.toString(), current.value]] : []
      )
    } finally {
      scope.stop()
    }
  }
)

it('keeps a late denial in the cache of the failed installation', async () => {
  const source = databaseRef(database, 'failed-install')
  const app = createApp({}).use(VueFire, { firebaseApp })
  const state = useSSRInitialState(undefined, firebaseApp, app)
  state.r[source.toString()] = 'owner'
  let cancel!: (error: Error) => void
  vi.mocked(onValue).mockImplementationOnce((_source, next, onCancel) => {
    if (typeof onCancel !== 'function') throw new Error('Missing cancel')
    cancel = onCancel
    next({ exists: () => true, val: () => 'other' } as DataSnapshot)
    return vi.fn()
  })
  const scope = effectScope()
  const install = () => {
    scope.run(() => useDatabaseObject(source))
    throw new Error('module failed')
  }
  try {
    expect(() =>
      createApp({}).runWithContext(() =>
        createApp({}).use(VueFire, { firebaseApp, modules: [install] })
      )
    ).toThrow('module failed')
    await nextTick()
    cancel(new Error('Permission denied'))
    expect(state.r[source.toString()]).toBe('owner')
  } finally {
    scope.stop()
  }
})

it('uses the owner at the first live path when starting without a source', async () => {
  const source = databaseRef(database, 'late-source')
  const selected = shallowRef<typeof source | null>(null)
  let cancel!: (error: Error) => void
  vi.mocked(onValue).mockImplementationOnce((_source, next, onCancel) => {
    if (typeof onCancel !== 'function') throw new Error('Missing cancel')
    cancel = onCancel
    next({ exists: () => true, val: () => 'loaded' } as DataSnapshot)
    return vi.fn()
  })
  const scope = effectScope()
  try {
    const binding = createApp({}).runWithContext(
      () => scope.run(() => useDatabaseObject(selected))!
    )
    const first = createApp({}).use(VueFire, { firebaseApp })
    const original = useSSRInitialState(undefined, firebaseApp, first)
    original.r[source.toString()] = 'first'
    selected.value = source
    await nextTick()
    await binding.promise.value

    const second = createApp({}).use(VueFire, { firebaseApp })
    const other = useSSRInitialState(undefined, firebaseApp, second)
    other.r[source.toString()] = 'second'
    cancel(new Error('Permission denied'))
    expect(other.r[source.toString()]).toBe('second')
    expect(original.r).not.toHaveProperty([source.toString()])
  } finally {
    scope.stop()
  }
})

it.each(['context-free', 'scoped'])(
  'evicts only the app that started the new %s Database subscription',
  async (kind) => {
    const selected = shallowRef(databaseRef(database, 'original'))
    const next = databaseRef(database, 'replacement')
    const key = next.toString()
    const first = createApp({}).use(VueFire, { firebaseApp })
    const context = kind === 'scoped' ? first : createApp({})
    const scope = effectScope()
    let cancel!: (error: Error) => void
    vi.mocked(onValue)
      .mockImplementationOnce((_source, notify) => {
        notify({ exists: () => true, val: () => 'loaded' } as DataSnapshot)
        return vi.fn()
      })
      .mockImplementationOnce((_source, _notify, onCancel) => {
        if (typeof onCancel !== 'function') throw new Error('Missing cancel')
        cancel = onCancel
        return vi.fn()
      })
    try {
      const bind = () => scope.run(() => useDatabaseObject(selected))!
      const binding = context.runWithContext(bind)
      await binding.promise.value
      const second = createApp({}).use(VueFire, { firebaseApp })
      const owner = kind === 'scoped' ? first : second
      const other = owner === first ? second : first
      const cache = useSSRInitialState(undefined, firebaseApp, owner).r
      const unrelated = useSSRInitialState(undefined, firebaseApp, other).r
      cache[key] = 'stale'
      unrelated[key] = 'unrelated'
      selected.value = next
      await nextTick()
      cancel(new Error('Permission denied'))
      await expect(binding.promise.value).rejects.toThrow('Permission denied')
      expect(cache).not.toHaveProperty([key])
      expect(unrelated[key]).toBe('unrelated')
      vi.mocked(onValue).mockReturnValueOnce(vi.fn())
      expect(context.runWithContext(bind).value).toBeUndefined()
    } finally {
      scope.stop()
    }
  }
)

it('clears a live read and unsubscribes when access is lost after loading', async () => {
  const unsubscribe = vi.fn()
  let cancel!: (error: Error) => void
  vi.mocked(onValue).mockImplementationOnce((_source, next, onCancel) => {
    if (typeof onCancel !== 'function')
      throw new Error('Missing cancellation handler')
    cancel = onCancel
    next({
      key: 'profile',
      exists: () => true,
      val: () => ({ label: 'previous' }),
    } as DataSnapshot)
    return unsubscribe
  })
  const scope = effectScope()
  const binding = createApp({}).runWithContext(
    () => scope.run(() => useDatabaseObject(databaseRef(database, 'profile')))!
  )
  try {
    await binding.promise.value
    expect(binding.value).toMatchObject({ label: 'previous' })
    expect(unsubscribe).not.toHaveBeenCalled()
    const denied = Object.assign(new Error('Denied'), {
      code: 'PERMISSION_DENIED',
    })
    cancel(denied)
    expect(binding.value).toBeNull()
    expect(binding.error.value).toBe(denied)
    await Promise.resolve()
    expect(unsubscribe).toHaveBeenCalledOnce()
  } finally {
    scope.stop()
  }
  expect(unsubscribe).toHaveBeenCalledOnce()
})

it('does not invalidate an independent read of the previous live path', async () => {
  const listeners: Array<{
    next: (snapshot: DataSnapshot) => void
    cancel: (error: Error) => void
  }> = []
  vi.mocked(onValue).mockImplementation((_source, next, cancel) => {
    if (typeof cancel !== 'function')
      throw new Error('Missing cancellation handler')
    listeners.push({ next, cancel })
    return vi.fn()
  })
  const snapshot = (label: string) =>
    ({
      key: 'profile',
      exists: () => true,
      val: () => ({ label }),
    }) as DataSnapshot
  const app = createApp({}).use(VueFire, { firebaseApp })
  const scope = effectScope()
  const source = databaseRef(database, 'profile')
  const selected = shallowRef(source)
  const state = useSSRInitialState(undefined, firebaseApp, app)
  try {
    const first = app.runWithContext(
      () => scope.run(() => useDatabaseObject(source))!
    )
    const waiting = usePendingPromises(firebaseApp, app)
    const second = app.runWithContext(
      () => scope.run(() => useDatabaseObject(selected))!
    )
    listeners[1].next(snapshot('initial'))
    await second.promise.value

    selected.value = databaseRef(database, 'private')
    state.r[selected.value.toString()] = { label: 'cached' }
    await nextTick()
    const denied = Object.assign(new Error('Denied'), {
      code: 'PERMISSION_DENIED',
    })
    listeners[2].cancel(denied)
    await expect(second.promise.value).rejects.toBe(denied)
    expect(state.r).not.toHaveProperty([selected.value.toString()])

    listeners[0].next(snapshot('allowed'))
    await first.promise.value
    await expect(waiting).resolves.toEqual([
      [source.toString(), { label: 'allowed' }],
    ])
  } finally {
    scope.stop()
  }
})

it.each(['data', 'error'] as const)(
  'discards an earlier read when a sync %s watcher stops on denial',
  async (trigger) => {
    const callbacks: Array<{
      next: (snapshot: DataSnapshot) => void
      cancel: (error: Error) => void
    }> = []
    vi.mocked(onValue).mockImplementation((_source, next, onCancel) => {
      if (typeof onCancel !== 'function')
        throw new Error('Missing cancellation handler')
      callbacks.push({ next, cancel: onCancel })
      return vi.fn()
    })

    const app = createApp({}).use(VueFire, { firebaseApp })
    const state = useSSRInitialState(undefined, firebaseApp, app)
    const source = databaseRef(database, 'profile')
    const key = source.toString()
    const firstScope = effectScope()
    const secondScope = effectScope()
    try {
      const first = app.runWithContext(
        () => firstScope.run(() => useDatabaseObject(source))!
      )
      state.r[key] = { label: 'hydrated' }
      const second = app.runWithContext(
        () => secondScope.run(() => useDatabaseObject(source))!
      )
      watch(
        trigger === 'data' ? second : second.error,
        () => secondScope.stop(),
        { flush: 'sync' }
      )

      const denied = Object.assign(new Error('Denied'), {
        code: 'PERMISSION_DENIED',
      })
      callbacks[1].cancel(denied)
      await expect(second.promise.value).rejects.toBe(denied)
      expect(second.value).toBeNull()

      callbacks[0].next({
        key: 'profile',
        exists: () => true,
        val: () => ({ label: 'previous' }),
      } as DataSnapshot)
      await first.promise.value
      expect(state.r).not.toHaveProperty([key])
      await expect(usePendingPromises(firebaseApp, app)).resolves.toEqual([])
    } finally {
      secondScope.stop()
      firstScope.stop()
    }
  }
)
