import {
  ref as databaseRef,
  onValue,
  type DataSnapshot,
} from 'firebase/database'
import { createApp, effectScope, watch } from 'vue'
import { expect, it, vi } from 'vitest'
import {
  VueFire,
  useDatabaseObject,
  usePendingPromises,
  useSSRInitialState,
} from '../../src'
import { database, firebaseApp } from '../utils'

vi.mock('firebase/database', async (importOriginal) => ({
  ...(await importOriginal<typeof import('firebase/database')>()),
  onValue: vi.fn(),
}))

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
