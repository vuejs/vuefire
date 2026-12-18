import {
  getDownloadURL,
  getMetadata,
  ref as storageRef,
} from 'firebase/storage'
import { createApp, effectScope, watch, type Ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import {
  VueFire,
  usePendingPromises,
  useSSRInitialState,
  useStorageFileMetadata,
  useStorageFileUrl,
} from '../../src'
import { firebaseApp, storage } from '../utils'

vi.mock('firebase/storage', async (importOriginal) => ({
  ...(await importOriginal<typeof import('firebase/storage')>()),
  getDownloadURL: vi.fn(),
  getMetadata: vi.fn(),
}))

const source = storageRef(storage, 'private/profile.png')
const denied = Object.assign(new Error('Denied'), {
  code: 'storage/unauthorized',
})

interface Binding {
  value: Ref<unknown>
  refresh: () => Promise<unknown>
}

describe.each([
  {
    name: 'URL',
    read: vi.mocked(getDownloadURL) as ReturnType<typeof vi.fn>,
    key: source.toString(),
    use(): Binding {
      const { url, refresh } = useStorageFileUrl(source)
      return { value: url, refresh }
    },
  },
  {
    name: 'metadata',
    read: vi.mocked(getMetadata) as ReturnType<typeof vi.fn>,
    key: 'm ' + source.toString(),
    use(): Binding {
      const { metadata, refresh } = useStorageFileMetadata(source)
      return { value: metadata, refresh }
    },
  },
])('denied Storage $name', ({ read, key, use }) => {
  function setup() {
    const app = createApp({}).use(VueFire, { firebaseApp })
    const state = useSSRInitialState(undefined, firebaseApp, app).s
    function bind() {
      const request = Promise.withResolvers<unknown>()
      read.mockReturnValueOnce(request.promise)
      const scope = effectScope()
      const binding = app.runWithContext(() => scope.run(use)!)
      return { ...binding, scope, request }
    }
    return { app, state, bind }
  }
  const settle = () => new Promise((resolve) => setTimeout(resolve))

  it.each(['before', 'after'])(
    'handles a denial %s another binding loads the same file',
    async (order) => {
      const { state, bind } = setup()
      const earlier = bind()
      const later = bind()
      if (order === 'before') {
        earlier.request.reject(denied)
        await settle()
      }
      later.request.resolve('current')
      await settle()
      expect(state[key]).toBe('current')
      if (order === 'after') {
        earlier.request.reject(denied)
        await settle()
        expect(state).not.toHaveProperty([key])
      }
      expect(later.value.value).toBe('current')
      earlier.scope.stop()
      later.scope.stop()
    }
  )

  it('discards an earlier read when a refresh is denied before the first load', async () => {
    const { app, state, bind } = setup()
    const earlier = bind()
    earlier.request.resolve('previous')
    await settle()
    expect(state[key]).toBe('previous')

    const later = bind()
    read.mockRejectedValueOnce(denied)
    await later.refresh()
    expect(later.value.value).toBeNull()
    later.scope.stop()
    await settle()
    expect(state).not.toHaveProperty([key])
    await expect(usePendingPromises(firebaseApp, app)).resolves.toEqual([])
    earlier.scope.stop()
  })

  it('discards an earlier read when the binding stops as soon as it is cleared', async () => {
    const { app, state, bind } = setup()
    const earlier = bind()
    state[key] = 'hydrated'
    const later = bind()
    watch(later.value, () => later.scope.stop(), { flush: 'sync' })
    later.request.reject(denied)
    await settle()
    expect(later.value.value).toBeNull()

    earlier.request.resolve('previous')
    await settle()
    expect(state).not.toHaveProperty([key])
    await expect(usePendingPromises(firebaseApp, app)).resolves.toEqual([])
    earlier.scope.stop()
  })
})
