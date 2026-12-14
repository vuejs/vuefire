import { ref as databaseRef } from 'firebase/database'
import { createApp, effectScope } from 'vue'
import { expect, it } from 'vitest'
import {
  VueFire,
  useDatabaseList,
  useDatabaseObject,
  usePendingPromises,
  useSSRInitialState,
} from '../../src'
import { database, firebaseApp } from '../utils'

it.each(['list', 'object'])(
  'clears a hydrated %s and releases denied reads',
  async (kind) => {
    const app = createApp({}).use(VueFire, { firebaseApp })
    const scope = effectScope()
    const state = useSSRInitialState(undefined, firebaseApp, app)
    const initial = { label: 'previous' }
    state.r.profile = kind === 'list' ? [initial] : initial
    const source = databaseRef(database, 'forbidden')
    const options = { ssrKey: 'profile' }
    const binding = app.runWithContext(
      () =>
        scope.run(() =>
          kind === 'list'
            ? useDatabaseList(source, options)
            : useDatabaseObject(source, options)
        )!
    )
    try {
      await expect(binding.promise.value).rejects.toMatchObject({
        code: 'PERMISSION_DENIED',
      })
      expect(binding.pending.value).toBe(false)
      expect(binding.error.value).toMatchObject({ code: 'PERMISSION_DENIED' })
      expect(binding.value).toEqual(kind === 'list' ? [] : null)
      expect(state.r).not.toHaveProperty('profile')
    } finally {
      scope.stop()
    }
    await expect(usePendingPromises(firebaseApp, app)).resolves.toEqual([])
  }
)
