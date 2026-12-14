import { ref as storageRef, getMetadata } from 'firebase/storage'
import { createApp, effectScope } from 'vue'
import { expect, it } from 'vitest'
import {
  VueFire,
  usePendingPromises,
  useSSRInitialState,
  useStorageFileMetadata,
  useStorageFileUrl,
} from '../../src'
import { firebaseApp, storage } from '../utils'

it('clears hydrated URL and metadata when Storage rules deny access', async () => {
  const source = storageRef(storage, 'forbidden/profile.png')
  await expect(getMetadata(source)).rejects.toMatchObject({
    code: 'storage/unauthorized',
  })
  const app = createApp({}).use(VueFire, { firebaseApp })
  const scope = effectScope()
  const state = useSSRInitialState(undefined, firebaseApp, app)
  const key = source.toString()
  state.s[key] = 'previous-url'
  state.s['m ' + key] = { name: 'previous.png' } as any
  const [file, info] = app.runWithContext(
    () =>
      scope.run(
        () =>
          [useStorageFileUrl(source), useStorageFileMetadata(source)] as const
      )!
  )
  try {
    expect(file.url.value).toBe('previous-url')
    expect(info.metadata.value?.name).toBe('previous.png')
    await Promise.all([file.promise.value, info.promise.value])
    expect(file.url.value).toBeNull()
    expect(info.metadata.value).toBeNull()
    expect(state.s[key]).toBeFalsy()
    expect(state.s['m ' + key]).toBeFalsy()
  } finally {
    scope.stop()
  }
  await expect(usePendingPromises(firebaseApp, app)).resolves.toEqual([])
})
