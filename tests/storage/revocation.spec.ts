import {
  getDownloadURL,
  getMetadata,
  ref as storageRef,
} from 'firebase/storage'
import { createApp, effectScope, watch, type Ref } from 'vue'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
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

  function initialCache(origin: string) {
    // Unmount the last installation to start without a browser owner.
    const app = createApp({ render: () => null }).use(VueFire, { firebaseApp })
    app.mount(document.createElement('div'))
    if (origin === 'fallback') app.unmount()
    else onTestFinished(() => app.unmount())
    return useSSRInitialState(undefined, firebaseApp).s
  }

  it.each(['app', 'fallback'])(
    'collects a fresh read after replacing the previous %s',
    async (origin) => {
      const original = initialCache(origin)
      const scope = effectScope()
      try {
        read.mockResolvedValueOnce('original')
        const binding = scope.run(use)!
        await usePendingPromises(firebaseApp)
        const { state } = setup()
        read.mockResolvedValueOnce('fresh')
        void binding.refresh()
        await expect(usePendingPromises(firebaseApp)).resolves.toEqual([
          [key, 'fresh'],
        ])
        expect(state[key]).toBe('fresh')
        expect(original[key]).toBe('original')
      } finally {
        scope.stop()
      }
    }
  )

  it('releases the old collector when a refresh switches apps mid-read', async () => {
    const original = setup()
    const scope = effectScope()
    const first = Promise.withResolvers<string>()
    read.mockReturnValueOnce(first.promise)
    try {
      const binding = scope.run(use)!
      const waiting = usePendingPromises(firebaseApp)
      const replacement = setup()
      read.mockResolvedValueOnce('fresh')
      void binding.refresh()
      await expect(waiting).resolves.toEqual([[key, null]])
      await expect(usePendingPromises(firebaseApp)).resolves.toEqual([
        [key, 'fresh'],
      ])
      first.reject(denied)
      await settle()
      expect(original.state).not.toHaveProperty([key])
      expect(replacement.state[key]).toBe('fresh')
      expect(binding.value.value).toBe('fresh')
    } finally {
      scope.stop()
    }
  })

  it('keeps a late denial with the app that collected the request', async () => {
    const { state } = setup()
    const scope = effectScope()
    try {
      read.mockResolvedValueOnce('original')
      const binding = scope.run(use)!
      await usePendingPromises(firebaseApp)
      const request = Promise.withResolvers<string>()
      read.mockReturnValueOnce(request.promise)
      const refresh = binding.refresh()
      const replacement = setup()
      replacement.state[key] = 'replacement'
      request.reject(denied)
      await refresh
      expect(state).not.toHaveProperty([key])
      expect(replacement.state[key]).toBe('replacement')
    } finally {
      scope.stop()
    }
  })

  it('collects an explicit binding in its own app after replacement', async () => {
    const { app, bind } = setup()
    const binding = bind()
    try {
      binding.request.resolve('original')
      await usePendingPromises(firebaseApp, app)
      setup()
      read.mockResolvedValueOnce('fresh')
      void binding.refresh()
      await expect(usePendingPromises(firebaseApp)).resolves.toEqual([])
      await expect(usePendingPromises(firebaseApp, app)).resolves.toEqual([
        [key, 'fresh'],
      ])
    } finally {
      binding.scope.stop()
    }
  })

  it.each(['app', 'fallback'])(
    'keeps a refresh with the previous %s if installation fails',
    async (origin) => {
      const state = initialCache(origin)
      const scope = effectScope()
      try {
        read.mockResolvedValueOnce('original')
        const binding = scope.run(use)!
        await usePendingPromises(firebaseApp)
        const request = Promise.withResolvers<string>()
        read.mockReturnValueOnce(request.promise)
        const refresh = () => {
          void binding.refresh()
          throw new Error('module failed')
        }
        expect(() =>
          createApp({}).use(VueFire, { firebaseApp, modules: [refresh] })
        ).toThrow('module failed')
        const pending = usePendingPromises(firebaseApp)
        request.resolve('fresh')
        await expect(pending).resolves.toEqual([[key, 'fresh']])
        expect(state[key]).toBe('fresh')
        expect(binding.value.value).toBe('fresh')
      } finally {
        scope.stop()
      }
    }
  )

  it('keeps a surviving binding in the failed app after rollback', async () => {
    const { state } = setup()
    state[key] = 'owner'
    const failed = createApp({})
    const scope = effectScope()
    let binding!: Binding
    try {
      read.mockResolvedValueOnce('initial')
      const install = () => {
        binding = scope.run(use)!
        throw new Error('module failed')
      }
      expect(() =>
        failed.use(VueFire, { firebaseApp, modules: [install] })
      ).toThrow('module failed')
      await usePendingPromises(firebaseApp, failed)

      read.mockResolvedValueOnce('fresh')
      void binding.refresh()
      await expect(usePendingPromises(firebaseApp)).resolves.toEqual([])
      await expect(usePendingPromises(firebaseApp, failed)).resolves.toEqual([
        [key, 'fresh'],
      ])
      expect(state[key]).toBe('owner')
    } finally {
      scope.stop()
    }
  })

  it('keeps a late denial from a failed install out of the restored cache', async () => {
    const { state } = setup()
    state[key] = 'owner'
    const scope = effectScope()
    const request = Promise.withResolvers<string>()
    read.mockReturnValueOnce(request.promise)
    try {
      const install = () => {
        scope.run(use)
        throw new Error('module failed')
      }
      expect(() =>
        createApp({}).use(VueFire, { firebaseApp, modules: [install] })
      ).toThrow('module failed')
      request.reject(denied)
      await settle()
      expect(state[key]).toBe('owner')
    } finally {
      scope.stop()
    }
  })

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
