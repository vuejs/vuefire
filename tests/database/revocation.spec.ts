import {
  ref as databaseRef,
  onValue,
  type DataSnapshot,
} from 'firebase/database'
import { createApp, effectScope } from 'vue'
import { expect, it, vi } from 'vitest'
import { useDatabaseObject } from '../../src'
import { database } from '../utils'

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
