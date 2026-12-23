import {
  deleteObject,
  getDownloadURL,
  getMetadata,
  ref as storageRef,
  updateMetadata,
} from 'firebase/storage'
import { createApp, effectScope, nextTick, shallowRef, watch } from 'vue'
import { expect, it, vi } from 'vitest'
import {
  VueFire,
  usePendingPromises,
  useSSRInitialState,
  useStorageFile,
  useStorageFileMetadata,
  useStorageFileUrl,
} from '../../src'
import { firebaseApp, storage } from '../utils'

vi.mock('firebase/storage', async (importOriginal) => ({
  ...(await importOriginal<typeof import('firebase/storage')>()),
  deleteObject: vi.fn(),
  getDownloadURL: vi.fn(),
  getMetadata: vi.fn(),
  updateMetadata: vi.fn(),
}))

const source = storageRef(storage, 'ssr/profile.png')
const url = vi.mocked(getDownloadURL)
const metadata = vi.mocked(getMetadata) as ReturnType<typeof vi.fn>
const updated = vi.mocked(updateMetadata) as ReturnType<typeof vi.fn>

function setup<T>(use: () => T) {
  const app = createApp({}).use(VueFire, { firebaseApp })
  const scope = effectScope()
  return {
    scope,
    binding: app.runWithContext(() => scope.run(use)!),
    state: useSSRInitialState(undefined, firebaseApp, app).s,
    pending: () => usePendingPromises(firebaseApp, app),
  }
}

it('collects the first file selected after VueFire is installed', async () => {
  const selected = shallowRef<typeof source | null>(null)
  const scope = effectScope()
  const binding = scope.run(() => useStorageFileUrl(selected))!
  const app = createApp({ render: () => null }).use(VueFire, { firebaseApp })
  app.mount(document.createElement('div'))
  try {
    url.mockResolvedValueOnce('first')
    selected.value = source
    await nextTick()
    await expect(usePendingPromises(firebaseApp)).resolves.toEqual([
      [source.toString(), 'first'],
    ])
    expect(binding.url.value).toBe('first')
  } finally {
    scope.stop()
    app.unmount()
  }
})

it('does not restore a deleted file from an earlier refresh', async () => {
  let finish!: () => void
  const read = new Promise<void>((resolve) => {
    finish = resolve
  })
  url
    .mockResolvedValueOnce('first')
    .mockReturnValueOnce(read.then(() => 'late'))
  metadata
    .mockResolvedValueOnce({ name: 'first' })
    .mockReturnValueOnce(read.then(() => ({ name: 'late' })))
  vi.mocked(deleteObject).mockResolvedValueOnce(undefined)
  const { binding, pending, state, scope } = setup(() => useStorageFile(source))
  try {
    await pending()
    const refresh = binding.refresh()
    await binding.deleteObject()
    finish()
    await expect(refresh).resolves.toEqual([null, null])
    expect(binding.url.value).toBeNull()
    expect(binding.metadata.value).toBeNull()
    await expect(pending()).resolves.toEqual([])
    expect(state).toEqual({})
  } finally {
    scope.stop()
  }
})

it('clears a file deleted in the same tick as its selection', async () => {
  const selected = shallowRef(source)
  const next = storageRef(storage, 'ssr/next.png')
  url.mockResolvedValueOnce('first').mockResolvedValueOnce('next')
  metadata
    .mockResolvedValueOnce({ name: 'first' })
    .mockResolvedValueOnce({ name: 'next' })
  vi.mocked(deleteObject).mockResolvedValueOnce(undefined)
  const { binding, pending, state, scope } = setup(() =>
    useStorageFile(selected)
  )
  try {
    await pending()
    selected.value = next
    await binding.deleteObject()
    expect(deleteObject).toHaveBeenLastCalledWith(next)
    await pending()
    expect(binding.url.value).toBeNull()
    expect(binding.metadata.value).toBeNull()
    expect(state).not.toHaveProperty([next.toString()])
    expect(state).not.toHaveProperty(['m ' + next.toString()])
  } finally {
    scope.stop()
  }
})

it.each(['switch', 'dispose'])(
  'invalidates the deleted file after a %s',
  async (action) => {
    const selected = shallowRef(source)
    const next = storageRef(storage, 'ssr/next.png')
    url.mockResolvedValueOnce('first')
    metadata.mockResolvedValueOnce({ name: 'first' })
    let finish!: () => void
    vi.mocked(deleteObject).mockReturnValueOnce(
      new Promise<void>((resolve) => {
        finish = resolve
      })
    )
    const { binding, pending, state, scope } = setup(() =>
      useStorageFile(selected)
    )
    try {
      await pending()
      expect(state[source.toString()]).toBe('first')
      expect(state['m ' + source.toString()]).toEqual({ name: 'first' })
      const deletion = binding.deleteObject()
      if (action === 'switch') {
        url.mockResolvedValueOnce('next')
        metadata.mockResolvedValueOnce({ name: 'next' })
        selected.value = next
        await nextTick()
        await pending()
      } else {
        scope.stop()
      }
      finish()
      await deletion
      expect(state).not.toHaveProperty([source.toString()])
      expect(state).not.toHaveProperty(['m ' + source.toString()])
      if (action === 'switch') {
        expect(binding.url.value).toBe('next')
        expect(binding.metadata.value).toEqual({ name: 'next' })
        expect(state[next.toString()]).toBe('next')
        expect(state['m ' + next.toString()]).toEqual({ name: 'next' })
      }
    } finally {
      scope.stop()
    }
  }
)

it('deletes a newly selected file in the replacement app without a watcher notification', async () => {
  let selected = source
  const next = storageRef(storage, 'ssr/next.png')
  const key = next.toString()
  url.mockResolvedValueOnce('first')
  metadata.mockResolvedValueOnce({ name: 'first' })
  vi.mocked(deleteObject).mockResolvedValueOnce(undefined)
  const scope = effectScope()
  try {
    const first = createApp({}).use(VueFire, { firebaseApp })
    const original = useSSRInitialState(undefined, firebaseApp, first).s
    original[key] = 'original'
    original['m ' + key] = 'original metadata'
    const binding = scope.run(() => useStorageFile(() => selected))!
    await usePendingPromises(firebaseApp)
    const second = createApp({}).use(VueFire, { firebaseApp })
    const replacement = useSSRInitialState(undefined, firebaseApp, second).s
    replacement[key] = 'next'
    replacement['m ' + key] = 'next metadata'
    selected = next
    await binding.deleteObject()
    await usePendingPromises(firebaseApp)
    expect(original[key]).toBe('original')
    expect(original['m ' + key]).toBe('original metadata')
    expect(replacement).toEqual({})
  } finally {
    scope.stop()
  }
})

it.each(['context-free', 'refreshed', 'without WeakRef', 'explicit', 'failed'])(
  'invalidates only the caches belonging to a %s deletion after app replacement',
  async (mode) => {
    const scope = effectScope()
    const first = createApp({}).use(VueFire, { firebaseApp })
    const original = useSSRInitialState(undefined, firebaseApp, first).s
    const bind = () => scope.run(() => useStorageFile(source))!
    url.mockResolvedValueOnce('original').mockResolvedValueOnce('fresh')
    metadata
      .mockResolvedValueOnce({ name: 'original' })
      .mockResolvedValueOnce({ name: 'fresh' })
    try {
      if (mode === 'without WeakRef') vi.stubGlobal('WeakRef', undefined)
      const binding = mode === 'explicit' ? first.runWithContext(bind) : bind()
      await usePendingPromises(firebaseApp)
      const second = createApp({}).use(VueFire, { firebaseApp })
      const replacement = useSSRInitialState(undefined, firebaseApp, second).s
      if (mode === 'refreshed' || mode === 'without WeakRef')
        await binding.refresh()
      else bind()
      await usePendingPromises(firebaseApp)
      if (mode === 'failed') {
        vi.mocked(deleteObject).mockRejectedValueOnce(new Error('offline'))
        await expect(binding.deleteObject()).rejects.toThrow('offline')
        expect(original[source.toString()]).toBe('original')
      } else {
        vi.mocked(deleteObject).mockResolvedValueOnce(undefined)
        await binding.deleteObject()
        expect(original).toEqual({})
      }
      if (mode === 'explicit' || mode === 'failed') {
        expect(replacement[source.toString()]).toBe('fresh')
        expect(replacement['m ' + source.toString()]).toEqual({ name: 'fresh' })
      } else expect(replacement).toEqual({})
    } finally {
      scope.stop()
      if (mode === 'without WeakRef') vi.unstubAllGlobals()
    }
  }
)

it('keeps the URL cache owner when a metadata update targets another file', async () => {
  const scope = effectScope()
  let selected = source
  url.mockResolvedValueOnce('original')
  metadata.mockResolvedValueOnce({ name: 'original' })
  updated.mockResolvedValueOnce({ name: 'other' })
  vi.mocked(deleteObject).mockResolvedValueOnce(undefined)
  try {
    const first = createApp({}).use(VueFire, { firebaseApp })
    const binding = scope.run(() => useStorageFile(() => selected))!
    await usePendingPromises(firebaseApp)
    const second = createApp({}).use(VueFire, { firebaseApp })
    const other = storageRef(storage, 'ssr/other.png')
    selected = other
    await binding.updateMetadata({ contentType: 'image/png' })
    await usePendingPromises(firebaseApp)
    selected = source
    await binding.deleteObject()
    expect(useSSRInitialState(undefined, firebaseApp, first).s).toEqual({})
    expect(useSSRInitialState(undefined, firebaseApp, second).s).toEqual({
      ['m ' + other.toString()]: { name: 'other' },
    })
  } finally {
    scope.stop()
  }
})

it.each(['getter', 'watcher', 'dispose', 'late refresh'])(
  'evicts a refresh in the replacement app after a %s during deletion',
  async (mode) => {
    const next = storageRef(storage, 'ssr/other.png')
    let selected = source
    const watched = shallowRef(source)
    const scope = effectScope()
    const deletion = Promise.withResolvers<void>()
    const read = Promise.withResolvers<void>()
    vi.mocked(deleteObject).mockReturnValueOnce(deletion.promise)
    url
      .mockResolvedValueOnce('first')
      .mockReturnValueOnce(read.promise.then(() => 'fresh'))
    metadata
      .mockResolvedValueOnce({ name: 'first' })
      .mockReturnValueOnce(read.promise.then(() => ({ name: 'fresh' })))
    try {
      const first = createApp({}).use(VueFire, { firebaseApp })
      const binding = scope.run(() =>
        useStorageFile(mode === 'watcher' ? watched : () => selected)
      )!
      await usePendingPromises(firebaseApp)
      const pending = binding.deleteObject()
      const second = createApp({}).use(VueFire, { firebaseApp })
      const replacement = useSSRInitialState(undefined, firebaseApp, second).s
      const refresh = binding.refresh()
      const collecting = usePendingPromises(firebaseApp)
      if (mode !== 'late refresh') {
        read.resolve()
        await collecting
        expect(replacement[source.toString()]).toBe('fresh')
      }
      if (mode === 'watcher') {
        url.mockResolvedValueOnce('other')
        metadata.mockResolvedValueOnce({ name: 'other' })
        watched.value = next
        await nextTick()
        await usePendingPromises(firebaseApp)
      } else if (mode === 'dispose') scope.stop()
      else selected = next

      deletion.resolve()
      await pending
      read.resolve()
      await refresh
      await collecting
      expect(useSSRInitialState(undefined, firebaseApp, first).s).toEqual({})
      expect(replacement).not.toHaveProperty([source.toString()])
      expect(replacement).not.toHaveProperty(['m ' + source.toString()])
      if (mode === 'watcher') {
        expect(replacement[next.toString()]).toBe('other')
        expect(binding.url.value).toBe('other')
        expect(binding.metadata.value).toEqual({ name: 'other' })
      }
    } finally {
      scope.stop()
    }
  }
)

it('keeps both new reads when clearing a deleted URL triggers a synchronous refresh', async () => {
  let selected = source
  url.mockResolvedValueOnce('first').mockResolvedValueOnce('next')
  metadata
    .mockResolvedValueOnce({ name: 'first' })
    .mockResolvedValueOnce({ name: 'next' })
  vi.mocked(deleteObject).mockResolvedValueOnce(undefined)
  const { binding, pending, scope } = setup(() =>
    useStorageFile(() => selected)
  )
  try {
    await pending()
    scope.run(() =>
      watch(
        binding.url,
        (value) => {
          if (value !== null) return
          selected = storageRef(storage, 'ssr/next.png')
          void binding.refresh()
        },
        { flush: 'sync' }
      )
    )
    await binding.deleteObject()
    await pending()
    expect(binding.url.value).toBe('next')
    expect(binding.metadata.value).toEqual({ name: 'next' })
  } finally {
    scope.stop()
  }
})

it.each(['same', 'different'])(
  'evicts the original file when a replacement app reads a %s file during deletion',
  async (file) => {
    const selected = shallowRef(source)
    const key = source.toString()
    const install = () => {
      const app = createApp({}).use(VueFire, { firebaseApp })
      return useSSRInitialState(undefined, firebaseApp, app).s
    }
    const original = install()
    const scope = effectScope()
    const deletion = Promise.withResolvers<void>()
    vi.mocked(deleteObject).mockReturnValueOnce(deletion.promise)
    url.mockResolvedValueOnce('original').mockResolvedValueOnce('fresh')
    metadata
      .mockResolvedValueOnce({ name: 'original' })
      .mockResolvedValueOnce({ name: 'fresh' })
    try {
      const binding = scope.run(() => useStorageFile(selected))!
      await usePendingPromises(firebaseApp)
      const pending = binding.deleteObject()
      const replacement = install()
      replacement[key] = 'another'
      replacement['m ' + key] = 'another metadata entry'
      if (file === 'same') await binding.refresh()
      else {
        selected.value = storageRef(storage, 'ssr/other.png')
        await nextTick()
      }
      await usePendingPromises(firebaseApp)
      deletion.resolve()
      await pending
      expect(original).toEqual({})
      if (file === 'same') {
        expect(replacement).toEqual({})
        expect(binding.url.value).toBeNull()
        expect(binding.metadata.value).toBeNull()
      } else {
        expect(replacement[key]).toBe('another')
        expect(replacement['m ' + key]).toBe('another metadata entry')
        expect(binding.url.value).toBe('fresh')
        expect(binding.metadata.value).toEqual({ name: 'fresh' })
      }
    } finally {
      scope.stop()
    }
  }
)

it('hydrates the latest URL when a refresh replaces the first request', async () => {
  url.mockResolvedValueOnce('first').mockResolvedValueOnce('second')
  const { binding, state, pending } = setup(() => useStorageFileUrl(source))
  binding.refresh()
  const key = source.toString()
  await expect(pending()).resolves.toEqual([[key, 'second']])
  expect(state[key]).toBe('second')
})

it('waits for a replacement URL refresh started during usePendingPromises', async () => {
  const first = Promise.withResolvers<string>()
  const second = Promise.withResolvers<string>()
  url.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
  const { binding, state, pending, scope } = setup(() =>
    useStorageFileUrl(source)
  )
  try {
    const waiting = pending()
    binding.refresh()
    // The first collector owns this replacement until it settles.
    await expect(pending()).resolves.toEqual([])
    first.resolve('first')
    await Promise.resolve()
    let settled = false
    void waiting.then(() => {
      settled = true
    })
    await new Promise((resolve) => setTimeout(resolve))
    expect(settled).toBe(false)

    second.resolve('second')
    const key = source.toString()
    await expect(waiting).resolves.toEqual([[key, 'second']])
    expect(state[key]).toBe('second')
    await expect(pending()).resolves.toEqual([])
  } finally {
    scope.stop()
  }
})

it('resolves usePendingPromises as soon as a faster replacement URL refresh settles', async () => {
  const first = Promise.withResolvers<string>()
  const second = Promise.withResolvers<string>()
  url.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
  const { binding, state, pending, scope } = setup(() =>
    useStorageFileUrl(source)
  )
  try {
    const waiting = pending()
    binding.refresh()
    second.resolve('second')
    const key = source.toString()
    await expect(waiting).resolves.toEqual([[key, 'second']])
    expect(state[key]).toBe('second')
    first.resolve('first')
    await new Promise((resolve) => setTimeout(resolve))
    expect(binding.url.value).toBe('second')
    expect(state[key]).toBe('second')
  } finally {
    scope.stop()
  }
})

it.each([
  ['refresh', { name: 'second' }],
  ['update', { name: 'updated' }],
] as const)(
  'waits for a replacement metadata %s started during usePendingPromises',
  async (action, expected) => {
    const first = Promise.withResolvers<{ name: string }>()
    const replacement = Promise.withResolvers<{ name: string }>()
    metadata.mockReset().mockReturnValueOnce(first.promise)
    updated.mockReset()
    if (action === 'refresh') {
      metadata.mockReturnValueOnce(replacement.promise)
    } else {
      updated.mockReturnValueOnce(replacement.promise)
    }

    const { binding, state, pending, scope } = setup(() =>
      useStorageFileMetadata(source)
    )
    try {
      const waiting = pending()
      if (action === 'refresh') void binding.refresh()
      else void binding.update({})
      first.resolve({ name: 'first' })
      let settled = false
      void waiting.then(() => {
        settled = true
      })
      await new Promise((resolve) => setTimeout(resolve))
      expect(settled).toBe(false)

      replacement.resolve(expected)
      const key = 'm ' + source.toString()
      await expect(waiting).resolves.toEqual([[key, expected]])
      expect(state[key]).toEqual(expected)
      await expect(pending()).resolves.toEqual([])
    } finally {
      scope.stop()
    }
  }
)

it('hydrates the new file when the selected file changes', async () => {
  const next = storageRef(storage, 'ssr/next.png')
  const selected = shallowRef(source)
  url.mockReset().mockResolvedValueOnce('first').mockResolvedValueOnce('next')
  metadata
    .mockReset()
    .mockResolvedValueOnce({ name: 'first' })
    .mockResolvedValueOnce({ name: 'next' })
  const { state, pending, scope } = setup(() =>
    useStorageFile(() => selected.value)
  )
  try {
    selected.value = next
    await nextTick()
    await expect(pending()).resolves.toEqual([
      [next.toString(), 'next'],
      ['m ' + next.toString(), { name: 'next' }],
    ])
    expect(state).not.toHaveProperty([source.toString()])
    expect(state).not.toHaveProperty(['m ' + source.toString()])
  } finally {
    scope.stop()
  }
})

it('keeps waiting on the new source when a sync watcher switches refs during refresh()', async () => {
  const next = storageRef(storage, 'ssr/next.png')
  const selectedUrl = shallowRef(source)
  const selectedMeta = shallowRef(source)
  const staleUrl = Promise.withResolvers<string>()
  const staleMeta = Promise.withResolvers<{ name: string }>()
  url
    .mockReset()
    .mockResolvedValueOnce('initial-url')
    .mockReturnValueOnce(staleUrl.promise)
    .mockResolvedValue('next-url')
  metadata
    .mockReset()
    .mockResolvedValueOnce({ name: 'initial-meta' })
    .mockReturnValueOnce(staleMeta.promise)
    .mockResolvedValue({ name: 'next-meta' })

  const { binding, state, pending, scope } = setup(() => ({
    fileUrl: useStorageFileUrl(() => selectedUrl.value),
    fileMeta: useStorageFileMetadata(() => selectedMeta.value),
  }))
  try {
    await pending()
    let switchedUrl = false
    let switchedMeta = false
    watch(
      binding.fileUrl.promise,
      () => {
        if (switchedUrl) return
        switchedUrl = true
        selectedUrl.value = next
        void binding.fileUrl.refresh()
      },
      { flush: 'sync' }
    )
    watch(
      binding.fileMeta.promise,
      () => {
        if (switchedMeta) return
        switchedMeta = true
        selectedMeta.value = next
        void binding.fileMeta.refresh()
      },
      { flush: 'sync' }
    )

    void binding.fileUrl.refresh()
    void binding.fileMeta.refresh()
    await expect(pending()).resolves.toEqual([
      [next.toString(), 'next-url'],
      ['m ' + next.toString(), { name: 'next-meta' }],
    ])
    expect(state[next.toString()]).toBe('next-url')
    expect(state['m ' + next.toString()]).toEqual({ name: 'next-meta' })
  } finally {
    scope.stop()
  }
})

it('keeps the loaded URL when a refresh fails', async () => {
  url.mockResolvedValueOnce('first').mockRejectedValueOnce(new Error('offline'))
  const { binding, state } = setup(() => useStorageFileUrl(source))
  await binding.promise.value
  await binding.refresh()
  await nextTick()
  expect(binding.url.value).toBe('first')
  expect(state[source.toString()]).toBe('first')
})

it('does not register a refresh after disposal', async () => {
  url.mockReset().mockResolvedValue('late')
  metadata.mockReset().mockResolvedValue({ name: 'late' })
  const { binding, scope, state, pending } = setup(() => useStorageFile(source))
  scope.stop()
  await binding.refresh()
  await expect(pending()).resolves.toEqual([])
  expect(state).toEqual({})
})

it.each([
  ['refresh', { name: 'second' }],
  ['update', { name: 'updated' }],
  ['failed update', null],
])(
  'hydrates the latest metadata after a %s replaces the first request',
  async (action, expected) => {
    metadata
      .mockReset()
      .mockResolvedValueOnce({ name: 'first' })
      .mockResolvedValueOnce({ name: 'second' })
    updated.mockReset()
    if (action === 'failed update') {
      updated.mockRejectedValueOnce(new Error('denied'))
    } else updated.mockResolvedValueOnce({ name: 'updated' })

    const { binding, state, pending } = setup(() =>
      useStorageFileMetadata(source)
    )
    if (action === 'refresh') binding.refresh()
    else binding.update({}).catch(() => {})
    const key = 'm ' + source.toString()
    await expect(pending()).resolves.toEqual([[key, expected]])
    expect(state[key]).toEqual(expected)
  }
)

it('hydrates a refresh() that replaces a pending update()', async () => {
  metadata
    .mockReset()
    .mockResolvedValueOnce({ name: 'first' })
    .mockResolvedValueOnce({ name: 'second' })
  updated.mockReset().mockReturnValueOnce(new Promise(() => {}))

  const { binding, state, pending, scope } = setup(() =>
    useStorageFileMetadata(source)
  )
  const key = 'm ' + source.toString()
  try {
    await expect(pending()).resolves.toEqual([[key, { name: 'first' }]])
    binding.update({})
    const waiting = pending()
    await binding.refresh()
    await expect(waiting).resolves.toEqual([[key, { name: 'second' }]])
    expect(state[key]).toEqual({ name: 'second' })
  } finally {
    scope.stop()
  }
})

it('publishes nothing new when update() fails on a binding that never loaded', async () => {
  const denied = Object.assign(new Error('Denied'), {
    code: 'storage/unauthorized',
  })
  metadata.mockReset().mockRejectedValueOnce(new Error('offline'))
  updated.mockReset().mockRejectedValueOnce(denied)

  const { binding, state, pending, scope } = setup(() =>
    useStorageFileMetadata(source)
  )
  const key = 'm ' + source.toString()
  try {
    await binding.promise.value
    await expect(binding.update({})).rejects.toBe(denied)
    expect(binding.metadata.value).toBeUndefined()
    await expect(pending()).resolves.toEqual([[key, null]])
    expect(state[key]).toBeNull()
  } finally {
    scope.stop()
  }
})

it('keeps loaded metadata and SSR state when update() is denied', async () => {
  const denied = Object.assign(new Error('Denied'), {
    code: 'storage/unauthorized',
  })
  metadata.mockReset().mockResolvedValueOnce({ name: 'first' })
  updated.mockReset().mockRejectedValueOnce(denied)

  const { binding, state, pending, scope } = setup(() =>
    useStorageFileMetadata(source)
  )
  const key = 'm ' + source.toString()
  try {
    await expect(pending()).resolves.toEqual([[key, { name: 'first' }]])
    await expect(binding.update({})).rejects.toBe(denied)
    expect(binding.metadata.value).toEqual({ name: 'first' })
    expect(state[key]).toEqual({ name: 'first' })
    await expect(pending()).resolves.toEqual([])
  } finally {
    scope.stop()
  }
})

it('keeps loaded metadata when a failed update() replaces an in-flight refresh()', async () => {
  const denied = Object.assign(new Error('Denied'), {
    code: 'storage/unauthorized',
  })
  const pendingRefresh = Promise.withResolvers<{ name: string }>()
  metadata
    .mockReset()
    .mockResolvedValueOnce({ name: 'first' })
    .mockReturnValueOnce(pendingRefresh.promise)
  updated.mockReset().mockRejectedValueOnce(denied)

  const { binding, state, pending, scope } = setup(() =>
    useStorageFileMetadata(source)
  )
  const key = 'm ' + source.toString()
  try {
    await expect(pending()).resolves.toEqual([[key, { name: 'first' }]])
    void binding.refresh()
    await expect(binding.update({})).rejects.toBe(denied)
    expect(binding.metadata.value).toEqual({ name: 'first' })
    expect(state[key]).toEqual({ name: 'first' })
    await expect(pending()).resolves.toEqual([[key, { name: 'first' }]])
  } finally {
    scope.stop()
  }
})

it('preserves an earlier pending read when a subsequent update() is denied before usePendingPromises', async () => {
  const denied = Object.assign(new Error('Denied'), {
    code: 'storage/unauthorized',
  })
  metadata.mockReset().mockResolvedValueOnce({ name: 'first' })
  updated.mockReset().mockRejectedValueOnce(denied)

  const { binding, state, pending, scope } = setup(() =>
    useStorageFileMetadata(source)
  )
  const key = 'm ' + source.toString()
  try {
    await binding.promise.value
    await expect(binding.update({})).rejects.toBe(denied)
    expect(binding.metadata.value).toEqual({ name: 'first' })
    expect(state[key]).toEqual({ name: 'first' })
    await expect(pending()).resolves.toEqual([[key, { name: 'first' }]])
  } finally {
    scope.stop()
  }
})

it('does not recreate a deleted SSR metadata entry when update() is denied', async () => {
  const denied = Object.assign(new Error('Denied'), {
    code: 'storage/unauthorized',
  })
  const app = createApp({}).use(VueFire, { firebaseApp })
  const state = useSSRInitialState(undefined, firebaseApp, app).s
  const key = 'm ' + source.toString()
  const scopeA = effectScope()
  const scopeB = effectScope()
  metadata
    .mockReset()
    .mockResolvedValueOnce({ name: 'secret' })
    .mockRejectedValueOnce(denied)
  updated.mockReset().mockRejectedValueOnce(denied)

  try {
    const bindingA = app.runWithContext(
      () => scopeA.run(() => useStorageFileMetadata(source))!
    )
    await bindingA.promise.value
    await nextTick()
    expect(state[key]).toEqual({ name: 'secret' })

    const bindingB = app.runWithContext(
      () => scopeB.run(() => useStorageFileMetadata(source))!
    )
    await bindingB.promise.value
    await nextTick()
    expect(bindingB.metadata.value).toBeNull()
    expect(state).not.toHaveProperty([key])

    await expect(bindingA.update({})).rejects.toBe(denied)
    await nextTick()
    expect(bindingA.metadata.value).toEqual({ name: 'secret' })
    expect(state).not.toHaveProperty([key])
    await expect(usePendingPromises(firebaseApp, app)).resolves.toEqual([])
  } finally {
    scopeA.stop()
    scopeB.stop()
  }
})

it('does not recreate a deleted SSR metadata entry when update() fails during usePendingPromises', async () => {
  const denied = Object.assign(new Error('Denied'), {
    code: 'storage/unauthorized',
  })
  const app = createApp({}).use(VueFire, { firebaseApp })
  const state = useSSRInitialState(undefined, firebaseApp, app).s
  const key = 'm ' + source.toString()
  const scopeA = effectScope()
  const scopeB = effectScope()
  const deferredUpdate = Promise.withResolvers<never>()
  metadata
    .mockReset()
    .mockResolvedValueOnce({ name: 'secret' })
    .mockRejectedValueOnce(denied)
  updated.mockReset().mockReturnValueOnce(deferredUpdate.promise)

  try {
    const bindingA = app.runWithContext(
      () => scopeA.run(() => useStorageFileMetadata(source))!
    )
    await bindingA.promise.value
    const bindingB = app.runWithContext(
      () => scopeB.run(() => useStorageFileMetadata(source))!
    )
    await bindingB.promise.value
    expect(state).not.toHaveProperty([key])

    const updatePromise = bindingA.update({})
    const waiting = usePendingPromises(firebaseApp, app)
    deferredUpdate.reject(denied)
    await expect(updatePromise).rejects.toBe(denied)
    await expect(waiting).resolves.toEqual([[key, null]])
    expect(bindingA.metadata.value).toEqual({ name: 'secret' })
    expect(state).not.toHaveProperty([key])
  } finally {
    scopeA.stop()
    scopeB.stop()
  }
})

it.each(['denied update()', 'dispose during update()'])(
  'does not recreate a deleted SSR metadata entry after a %s when the denied read registered first',
  async (action) => {
    const denied = Object.assign(new Error('Denied'), {
      code: 'storage/unauthorized',
    })
    const app = createApp({}).use(VueFire, { firebaseApp })
    const state = useSSRInitialState(undefined, firebaseApp, app).s
    const key = 'm ' + source.toString()
    const scopeA = effectScope()
    const scopeB = effectScope()
    const deniedRead = Promise.withResolvers<never>()
    const deferredUpdate = Promise.withResolvers<never>()
    metadata
      .mockReset()
      .mockReturnValueOnce(deniedRead.promise)
      .mockResolvedValueOnce({ name: 'secret' })
    updated.mockReset().mockReturnValueOnce(deferredUpdate.promise)

    try {
      const bindingB = app.runWithContext(
        () => scopeB.run(() => useStorageFileMetadata(source))!
      )
      const bindingA = app.runWithContext(
        () => scopeA.run(() => useStorageFileMetadata(source))!
      )
      await bindingA.promise.value
      await nextTick()
      expect(state[key]).toEqual({ name: 'secret' })

      deniedRead.reject(denied)
      await bindingB.promise.value
      expect(state).not.toHaveProperty([key])

      const updatePromise = bindingA.update({})
      if (action === 'dispose during update()') {
        updatePromise.catch(() => {})
        scopeA.stop()
      }
      deferredUpdate.reject(denied)
      await expect(updatePromise).rejects.toBe(denied)
      await nextTick()
      expect(state).not.toHaveProperty([key])
      await expect(usePendingPromises(firebaseApp, app)).resolves.toEqual([])
    } finally {
      scopeA.stop()
      scopeB.stop()
    }
  }
)

it.each(['failed update()', 'dispose'])(
  'does not restore a deleted SSR metadata entry from a consumed collector on %s',
  async (action) => {
    const denied = Object.assign(new Error('Denied'), {
      code: 'storage/unauthorized',
    })
    const app = createApp({}).use(VueFire, { firebaseApp })
    const state = useSSRInitialState(undefined, firebaseApp, app).s
    const key = 'm ' + source.toString()
    const scopeA = effectScope()
    const scopeB = effectScope()
    const deferredUpdate = Promise.withResolvers<never>()
    metadata
      .mockReset()
      .mockResolvedValueOnce({ name: 'secret' })
      .mockRejectedValueOnce(denied)
    updated.mockReset().mockReturnValueOnce(deferredUpdate.promise)

    try {
      const bindingA = app.runWithContext(
        () => scopeA.run(() => useStorageFileMetadata(source))!
      )
      await bindingA.promise.value
      await nextTick()
      expect(state[key]).toEqual({ name: 'secret' })

      const updatePromise = bindingA.update({})
      const waiting = usePendingPromises(firebaseApp, app)

      const bindingB = app.runWithContext(
        () => scopeB.run(() => useStorageFileMetadata(source))!
      )
      await bindingB.promise.value
      expect(state).not.toHaveProperty([key])

      if (action === 'dispose') {
        updatePromise.catch(() => {})
        scopeA.stop()
      }
      deferredUpdate.reject(denied)
      await expect(updatePromise).rejects.toBe(denied)
      await expect(waiting).resolves.toEqual([[key, null]])
      await nextTick()
      expect(bindingA.metadata.value).toEqual({ name: 'secret' })
      expect(state).not.toHaveProperty([key])
    } finally {
      scopeA.stop()
      scopeB.stop()
    }
  }
)

it('follows a refresh started by a sibling response while the first collector still waits', async () => {
  const sibling = Promise.withResolvers<string>()
  const replacement = Promise.withResolvers<string>()
  url
    .mockReset()
    .mockReturnValueOnce(new Promise(() => {}))
    .mockReturnValueOnce(sibling.promise)
    .mockReturnValueOnce(replacement.promise)
  const { binding, pending, scope } = setup(() => ({
    first: useStorageFileUrl(source),
    second: useStorageFileUrl(source),
  }))
  try {
    const waiting = pending()
    sibling.resolve('sibling')
    await binding.second.promise.value
    void binding.first.refresh()
    const next = pending()
    await nextTick()
    replacement.resolve('replacement')
    await expect(waiting).resolves.toEqual([[source.toString(), 'replacement']])
    await expect(next).resolves.toEqual([])
  } finally {
    scope.stop()
  }
})

it('registers a refresh in a new collector after a sibling fallback finished the first', async () => {
  url
    .mockReset()
    .mockReturnValueOnce(new Promise(() => {}))
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce('fresh')
  const { binding, pending, scope } = setup(() => {
    const first = useStorageFileUrl(source)
    useStorageFileUrl(source)
    return first
  })
  try {
    await expect(pending()).resolves.toEqual([[source.toString(), null]])
    void binding.refresh()
    await expect(pending()).resolves.toEqual([[source.toString(), 'fresh']])
  } finally {
    scope.stop()
  }
})

it('keeps the latest refresh when a slower sibling belongs to a second collector', async () => {
  const sibling = Promise.withResolvers<string>()
  url
    .mockReset()
    .mockReturnValueOnce(new Promise(() => {}))
    .mockReturnValueOnce(sibling.promise)
    .mockResolvedValueOnce('latest')
  const app = createApp({}).use(VueFire, { firebaseApp })
  const scope = effectScope()
  const bind = () =>
    app.runWithContext(() => scope.run(() => useStorageFileUrl(source))!)
  const key = source.toString()
  try {
    const first = bind()
    const waiting = usePendingPromises(firebaseApp, app)
    bind()
    void first.refresh()
    const second = usePendingPromises(firebaseApp, app)
    await expect(waiting).resolves.toEqual([[key, 'latest']])
    sibling.resolve('older')
    await expect(second).resolves.toEqual([[key, 'latest']])
    expect(useSSRInitialState(undefined, firebaseApp, app).s[key]).toBe(
      'latest'
    )
  } finally {
    scope.stop()
  }
})

function setupFileReads() {
  const app = createApp({}).use(VueFire, { firebaseApp })
  const scope = effectScope()
  const bind = () =>
    app.runWithContext(
      () =>
        scope.run(() => ({
          fileUrl: useStorageFileUrl(source),
          fileMeta: useStorageFileMetadata(source),
        }))!
    )
  return { app, scope, bind }
}

it.each([false, true])(
  'evicts published Storage data on the first late denial (separate collector: %s)',
  async (separate) => {
    const late = Promise.withResolvers<never>()
    const slow = Promise.withResolvers<string>()
    const other = storageRef(storage, 'ssr/other.png')
    const key = source.toString()
    const fresh = { name: 'fresh' }
    url
      .mockReset()
      .mockReturnValueOnce(late.promise)
      .mockResolvedValueOnce('fresh')
      .mockReturnValueOnce(slow.promise)
    metadata
      .mockReset()
      .mockReturnValueOnce(late.promise)
      .mockResolvedValueOnce(fresh)
    const { app, scope, bind } = setupFileReads()
    const state = useSSRInitialState(undefined, firebaseApp, app).s
    try {
      const first = bind()
      const earlier = separate
        ? usePendingPromises(firebaseApp, app)
        : undefined
      const second = bind()
      // Keep the collection open after both results for the shared file arrive.
      app.runWithContext(() => scope.run(() => useStorageFileUrl(other)))
      const waiting = usePendingPromises(firebaseApp, app)
      await Promise.all([
        second.fileUrl.promise.value,
        second.fileMeta.promise.value,
      ])
      expect(state).toEqual({ [key]: 'fresh', ['m ' + key]: fresh })

      // Starting the successful request later does not establish that access
      // is still allowed when the first denial arrives.
      late.reject(
        Object.assign(new Error('Denied'), { code: 'storage/unauthorized' })
      )
      await Promise.all([
        first.fileUrl.promise.value,
        first.fileMeta.promise.value,
      ])
      expect(state).toEqual({})
      expect(first.fileUrl.url.value).toBeNull()
      expect(first.fileMeta.metadata.value).toBeNull()
      expect(second.fileUrl.url.value).toBe('fresh')
      expect(second.fileMeta.metadata.value).toEqual(fresh)

      const cleared = [
        [key, null],
        ['m ' + key, null],
      ]
      if (earlier) await expect(earlier).resolves.toEqual(cleared)
      slow.resolve('other')
      await expect(waiting).resolves.toEqual([
        ...cleared,
        [other.toString(), 'other'],
      ])
      expect(state).toEqual({ [other.toString()]: 'other' })
    } finally {
      scope.stop()
    }
  }
)

it.each([false, true])(
  'honors a first denial after a sibling replaces the pending list (refresh settled: %s)',
  async (settled) => {
    const late = Promise.withResolvers<never>()
    const refresh = Promise.withResolvers<string>()
    url
      .mockReset()
      .mockReturnValueOnce(late.promise)
      .mockResolvedValueOnce('first')
      .mockReturnValueOnce(refresh.promise)
    metadata
      .mockReset()
      .mockReturnValueOnce(late.promise)
      .mockResolvedValueOnce({ name: 'first' })
      .mockReturnValueOnce(refresh.promise.then((name) => ({ name })))
    const { app, scope, bind } = setupFileReads()
    const key = source.toString()
    const state = useSSRInitialState(undefined, firebaseApp, app).s
    try {
      const first = bind()
      const sibling = bind()
      await Promise.all([
        sibling.fileUrl.promise.value,
        sibling.fileMeta.promise.value,
      ])
      expect(state).toEqual({ [key]: 'first', ['m ' + key]: { name: 'first' } })

      // The sibling trimmed the first read. Refreshing now replaces the list.
      const refreshed = Promise.all([
        sibling.fileUrl.refresh(),
        sibling.fileMeta.refresh(),
      ])
      if (settled) {
        refresh.resolve('fresh')
        await refreshed
        expect(state).toEqual({
          [key]: 'fresh',
          ['m ' + key]: { name: 'fresh' },
        })
      }
      late.reject(
        Object.assign(new Error('Denied'), { code: 'storage/unauthorized' })
      )
      await Promise.all([
        first.fileUrl.promise.value,
        first.fileMeta.promise.value,
      ])
      expect(state).toEqual({})

      if (settled) {
        await expect(usePendingPromises(firebaseApp, app)).resolves.toEqual([
          [key, null],
          ['m ' + key, null],
        ])
      } else {
        // The old list must not unregister the still-running refresh.
        refresh.resolve('fresh')
        await refreshed
        await expect(usePendingPromises(firebaseApp, app)).resolves.toEqual([
          [key, 'fresh'],
          ['m ' + key, { name: 'fresh' }],
        ])
      }
    } finally {
      scope.stop()
    }
  }
)

it.each([false, true])(
  'ignores a late denial from an already discarded Storage read (separate collector: %s)',
  async (separate) => {
    const late = Promise.withResolvers<never>()
    const denied = Object.assign(new Error('Denied'), {
      code: 'storage/unauthorized',
    })
    const fresh = { name: 'fresh' }
    url
      .mockReset()
      .mockReturnValueOnce(late.promise)
      .mockRejectedValueOnce(denied)
      .mockResolvedValueOnce('fresh')
    metadata
      .mockReset()
      .mockReturnValueOnce(late.promise)
      .mockRejectedValueOnce(denied)
      .mockResolvedValueOnce(fresh)
    const { app, scope, bind } = setupFileReads()
    const key = source.toString()
    try {
      const first = bind()
      const waiting = separate
        ? usePendingPromises(firebaseApp, app)
        : undefined
      const second = bind()
      await Promise.all([
        second.fileUrl.promise.value,
        second.fileMeta.promise.value,
      ])
      const third = bind()
      await Promise.all([
        third.fileUrl.promise.value,
        third.fileMeta.promise.value,
      ])
      await nextTick()
      const state = useSSRInitialState(undefined, firebaseApp, app).s
      expect(state).toEqual({ [key]: 'fresh', ['m ' + key]: fresh })
      late.reject(denied)
      await Promise.all([
        first.fileUrl.promise.value,
        first.fileMeta.promise.value,
        waiting,
      ])
      await expect(usePendingPromises(firebaseApp, app)).resolves.toEqual([
        [key, 'fresh'],
        ['m ' + key, fresh],
      ])
      expect(state).toEqual({ [key]: 'fresh', ['m ' + key]: fresh })
    } finally {
      scope.stop()
    }
  }
)

it('waits for a replacement URL refresh after another binding already published', async () => {
  const first = Promise.withResolvers<string>()
  const replacement = Promise.withResolvers<string>()
  url
    .mockReset()
    .mockReturnValueOnce(first.promise)
    .mockResolvedValueOnce('from-second')
    .mockReturnValueOnce(replacement.promise)

  const app = createApp({}).use(VueFire, { firebaseApp })
  const state = useSSRInitialState(undefined, firebaseApp, app).s
  const key = source.toString()
  const scope1 = effectScope()
  const scope2 = effectScope()
  try {
    const binding1 = app.runWithContext(
      () => scope1.run(() => useStorageFileUrl(source))!
    )
    const binding2 = app.runWithContext(
      () => scope2.run(() => useStorageFileUrl(source))!
    )
    await binding2.promise.value
    await nextTick()
    expect(state[key]).toBe('from-second')

    void binding1.refresh()
    const waiting = usePendingPromises(firebaseApp, app)
    replacement.resolve('from-replacement')
    await expect(waiting).resolves.toEqual([[key, 'from-replacement']])
    expect(state[key]).toBe('from-replacement')
  } finally {
    scope1.stop()
    scope2.stop()
  }
})

it('switches an active SSR wait to a promoted replacement without waiting on a slower sibling', async () => {
  const initialA = Promise.withResolvers<string>()
  const slowB = Promise.withResolvers<string>()
  const replacementA = Promise.withResolvers<string>()
  url
    .mockReset()
    .mockReturnValueOnce(initialA.promise)
    .mockReturnValueOnce(slowB.promise)
    .mockReturnValueOnce(replacementA.promise)

  const app = createApp({}).use(VueFire, { firebaseApp })
  const state = useSSRInitialState(undefined, firebaseApp, app).s
  const key = source.toString()
  const scopeA = effectScope()
  const scopeB = effectScope()
  try {
    const bindingA = app.runWithContext(
      () => scopeA.run(() => useStorageFileUrl(source))!
    )
    app.runWithContext(() => scopeB.run(() => useStorageFileUrl(source))!)
    const waiting = usePendingPromises(firebaseApp, app)

    void bindingA.refresh()
    replacementA.resolve('from-A-refresh')
    await expect(waiting).resolves.toEqual([[key, 'from-A-refresh']])
    expect(state[key]).toBe('from-A-refresh')
  } finally {
    scopeA.stop()
    scopeB.stop()
  }
})

it('waits for a replacement metadata update after another binding already published', async () => {
  const first = Promise.withResolvers<{ name: string }>()
  const replacement = Promise.withResolvers<{ name: string }>()
  metadata
    .mockReset()
    .mockReturnValueOnce(first.promise)
    .mockResolvedValueOnce({ name: 'from-second' })
  updated.mockReset().mockReturnValueOnce(replacement.promise)

  const app = createApp({}).use(VueFire, { firebaseApp })
  const state = useSSRInitialState(undefined, firebaseApp, app).s
  const key = 'm ' + source.toString()
  const scope1 = effectScope()
  const scope2 = effectScope()
  try {
    const binding1 = app.runWithContext(
      () => scope1.run(() => useStorageFileMetadata(source))!
    )
    const binding2 = app.runWithContext(
      () => scope2.run(() => useStorageFileMetadata(source))!
    )
    await binding2.promise.value
    await nextTick()
    expect(state[key]).toEqual({ name: 'from-second' })

    void binding1.update({})
    const waiting = usePendingPromises(firebaseApp, app)
    replacement.resolve({ name: 'from-update' })
    await expect(waiting).resolves.toEqual([[key, { name: 'from-update' }]])
    expect(state[key]).toEqual({ name: 'from-update' })
  } finally {
    scope1.stop()
    scope2.stop()
  }
})

it('discards an older in-flight read when a replacement refresh is denied', async () => {
  const denied = Object.assign(new Error('Denied'), {
    code: 'storage/unauthorized',
  })
  const initialB = Promise.withResolvers<string>()
  const readA = Promise.withResolvers<string>()
  url
    .mockReset()
    .mockReturnValueOnce(initialB.promise)
    .mockReturnValueOnce(readA.promise)
    .mockRejectedValueOnce(denied)

  const app = createApp({}).use(VueFire, { firebaseApp })
  const state = useSSRInitialState(undefined, firebaseApp, app).s
  const key = source.toString()
  const scopeA = effectScope()
  const scopeB = effectScope()
  try {
    const bindingB = app.runWithContext(
      () => scopeB.run(() => useStorageFileUrl(source))!
    )
    const bindingA = app.runWithContext(
      () => scopeA.run(() => useStorageFileUrl(source))!
    )
    await bindingB.refresh()
    expect(bindingB.url.value).toBeNull()
    expect(state).not.toHaveProperty([key])

    readA.resolve('stale-from-A')
    await bindingA.promise.value
    await nextTick()
    expect(state).not.toHaveProperty([key])
    await expect(usePendingPromises(firebaseApp, app)).resolves.toEqual([])
  } finally {
    scopeA.stop()
    scopeB.stop()
  }
})

it('does not overwrite another binding metadata with null when a replacement update() fails', async () => {
  const denied = Object.assign(new Error('Denied'), {
    code: 'storage/unauthorized',
  })
  const initialA = Promise.withResolvers<{ name: string }>()
  metadata
    .mockReset()
    .mockReturnValueOnce(initialA.promise)
    .mockResolvedValueOnce({ name: 'good' })
  updated.mockReset().mockRejectedValueOnce(denied)

  const app = createApp({}).use(VueFire, { firebaseApp })
  const state = useSSRInitialState(undefined, firebaseApp, app).s
  const key = 'm ' + source.toString()
  const scopeA = effectScope()
  const scopeB = effectScope()
  try {
    const bindingA = app.runWithContext(
      () => scopeA.run(() => useStorageFileMetadata(source))!
    )
    const bindingB = app.runWithContext(
      () => scopeB.run(() => useStorageFileMetadata(source))!
    )
    await bindingB.promise.value
    await nextTick()
    expect(state[key]).toEqual({ name: 'good' })

    await expect(bindingA.update({})).rejects.toBe(denied)
    await nextTick()
    expect(state[key]).toEqual({ name: 'good' })
    await expect(usePendingPromises(firebaseApp, app)).resolves.toEqual([
      [key, { name: 'good' }],
    ])
  } finally {
    scopeA.stop()
    scopeB.stop()
  }
})

it('keeps newer cached metadata from another binding when a failed update() replaces an in-flight refresh()', async () => {
  const denied = Object.assign(new Error('Denied'), {
    code: 'storage/unauthorized',
  })
  const pendingRefresh = Promise.withResolvers<{ name: string }>()
  metadata
    .mockReset()
    .mockResolvedValueOnce({ name: 'old' })
    .mockResolvedValueOnce({ name: 'newer' })
    .mockReturnValueOnce(pendingRefresh.promise)
  updated.mockReset().mockRejectedValueOnce(denied)

  const app = createApp({}).use(VueFire, { firebaseApp })
  const state = useSSRInitialState(undefined, firebaseApp, app).s
  const key = 'm ' + source.toString()
  const scopeA = effectScope()
  const scopeB = effectScope()
  try {
    const bindingA = app.runWithContext(
      () => scopeA.run(() => useStorageFileMetadata(source))!
    )
    await bindingA.promise.value
    await nextTick()
    const bindingB = app.runWithContext(
      () => scopeB.run(() => useStorageFileMetadata(source))!
    )
    await bindingB.promise.value
    await nextTick()
    expect(state[key]).toEqual({ name: 'newer' })

    void bindingA.refresh()
    await expect(bindingA.update({})).rejects.toBe(denied)
    await nextTick()
    expect(state[key]).toEqual({ name: 'newer' })
    await expect(usePendingPromises(firebaseApp, app)).resolves.toEqual([
      [key, { name: 'newer' }],
    ])
  } finally {
    scopeA.stop()
    scopeB.stop()
  }
})

it.each(['immediate', 'on rejection', 'after rejection'])(
  'does not restore metadata when a sibling read is denied %s during a failed update',
  async (timing) => {
    const denied = Object.assign(new Error('Denied'), {
      code: 'storage/unauthorized',
    })
    const deniedRefreshB = Promise.withResolvers<never>()
    const pendingRefreshA = Promise.withResolvers<{ name: string }>()
    const deferredUpdate = Promise.withResolvers<never>()
    metadata
      .mockReset()
      .mockResolvedValueOnce({ name: 'secret' })
      .mockReturnValueOnce(deniedRefreshB.promise)
      .mockReturnValueOnce(pendingRefreshA.promise)
    updated.mockReset().mockReturnValueOnce(deferredUpdate.promise)

    const app = createApp({}).use(VueFire, { firebaseApp })
    const state = useSSRInitialState(undefined, firebaseApp, app).s
    const key = 'm ' + source.toString()
    const scopeA = effectScope()
    const scopeB = effectScope()
    try {
      const bindingA = app.runWithContext(
        () => scopeA.run(() => useStorageFileMetadata(source))!
      )
      await expect(usePendingPromises(firebaseApp, app)).resolves.toEqual([
        [key, { name: 'secret' }],
      ])

      app.runWithContext(
        () => scopeB.run(() => useStorageFileMetadata(source))!
      )
      void bindingA.refresh()
      const updatePromise = bindingA.update({})
      const waiting = usePendingPromises(firebaseApp, app)

      if (timing === 'on rejection') {
        void updatePromise.catch(() => deniedRefreshB.reject(denied))
      } else if (timing === 'after rejection') {
        void updatePromise.catch(() =>
          queueMicrotask(() => deniedRefreshB.reject(denied))
        )
      }
      deferredUpdate.reject(denied)
      if (timing === 'immediate') deniedRefreshB.reject(denied)
      await expect(updatePromise).rejects.toBe(denied)
      await expect(waiting).resolves.toEqual([[key, null]])
      expect(state).not.toHaveProperty([key])
      expect(bindingA.metadata.value).toEqual({ name: 'secret' })
    } finally {
      scopeA.stop()
      scopeB.stop()
    }
  }
)

it('does not republish local URL or metadata on an offline refresh after a sibling denial', async () => {
  const denied = Object.assign(new Error('Denied'), {
    code: 'storage/unauthorized',
  })
  const offline = new Error('offline')
  url
    .mockReset()
    .mockResolvedValueOnce('previous')
    .mockRejectedValueOnce(denied)
    .mockRejectedValueOnce(offline)
    .mockResolvedValueOnce('new')
  metadata
    .mockReset()
    .mockResolvedValueOnce({ name: 'previous' })
    .mockRejectedValueOnce(denied)
    .mockRejectedValueOnce(offline)
    .mockResolvedValueOnce({ name: 'new' })
  const app = createApp({}).use(VueFire, { firebaseApp })
  const scope = effectScope()
  const bind = () =>
    app.runWithContext(() => scope.run(() => useStorageFile(source))!)
  const state = useSSRInitialState(undefined, firebaseApp, app).s
  const key = source.toString()
  try {
    const first = bind()
    await usePendingPromises(firebaseApp, app)
    bind()
    await usePendingPromises(firebaseApp, app)
    expect(state).toEqual({})

    await first.refresh()
    await expect(usePendingPromises(firebaseApp, app)).resolves.toEqual([
      [key, null],
      ['m ' + key, null],
    ])
    expect(state).toEqual({})
    expect(first.url.value).toBe('previous')
    expect(first.metadata.value).toEqual({ name: 'previous' })

    await first.refresh()
    await usePendingPromises(firebaseApp, app)
    expect(state).toEqual({ [key]: 'new', ['m ' + key]: { name: 'new' } })
  } finally {
    scope.stop()
  }
})

it('registers a replacement refresh in a fresh collector after the earlier one was consumed', async () => {
  const first = Promise.withResolvers<string>()
  const replacement = Promise.withResolvers<string>()
  url
    .mockReset()
    .mockReturnValueOnce(first.promise)
    .mockResolvedValueOnce('from-second')
    .mockReturnValueOnce(replacement.promise)

  const app = createApp({}).use(VueFire, { firebaseApp })
  const state = useSSRInitialState(undefined, firebaseApp, app).s
  const key = source.toString()
  const scope1 = effectScope()
  const scope2 = effectScope()
  try {
    const binding1 = app.runWithContext(
      () => scope1.run(() => useStorageFileUrl(source))!
    )
    app.runWithContext(() => scope2.run(() => useStorageFileUrl(source))!)
    await expect(usePendingPromises(firebaseApp, app)).resolves.toEqual([
      [key, 'from-second'],
    ])

    void binding1.refresh()
    const waiting = usePendingPromises(firebaseApp, app)
    replacement.resolve('from-replacement')
    await expect(waiting).resolves.toEqual([[key, 'from-replacement']])
    expect(state[key]).toBe('from-replacement')
  } finally {
    scope1.stop()
    scope2.stop()
  }
})

const missingObject = Object.assign(new Error('File not found'), {
  code: 'storage/object-not-found',
})

it.each(['missing', 'offline'])(
  'checks the cached file after switching sources when the read fails (%s)',
  async (failure) => {
    const next = storageRef(storage, 'ssr/next.png')
    const selected = shallowRef(source)
    const missing = failure === 'missing'
    const error = missing
      ? missingObject
      : Object.assign(new Error('offline'), {
          code: 'storage/retry-limit-exceeded',
        })
    const key = next.toString()
    const cached = { name: 'cached' }
    url
      .mockReset()
      .mockResolvedValueOnce('cached')
      .mockResolvedValueOnce('first')
      .mockRejectedValueOnce(error)
    metadata
      .mockReset()
      .mockResolvedValueOnce(cached)
      .mockResolvedValueOnce({ name: 'first' })
      .mockRejectedValueOnce(error)

    const { binding, state, pending, scope } = setup(() => {
      useStorageFileUrl(next)
      useStorageFileMetadata(next)
      return {
        fileUrl: useStorageFileUrl(selected),
        fileMeta: useStorageFileMetadata(selected),
      }
    })
    try {
      await pending()
      expect(state[key]).toBe('cached')
      expect(state['m ' + key]).toEqual(cached)
      selected.value = next
      await nextTick()
      await expect(pending()).resolves.toEqual([
        [key, missing ? null : 'cached'],
        ['m ' + key, missing ? null : cached],
      ])
      if (missing) {
        expect(binding.fileUrl.url.value).toBeNull()
        expect(binding.fileMeta.metadata.value).toBeNull()
        expect(state).not.toHaveProperty([key])
        expect(state).not.toHaveProperty(['m ' + key])
      } else {
        expect(state[key]).toBe('cached')
        expect(state['m ' + key]).toEqual(cached)
      }
      expect(state[source.toString()]).toBe('first')
      expect(state['m ' + source.toString()]).toEqual({ name: 'first' })
    } finally {
      scope.stop()
    }
  }
)

it('keeps an initially missing URL and metadata undefined', async () => {
  url.mockReset().mockRejectedValueOnce(missingObject)
  metadata.mockReset().mockRejectedValueOnce(missingObject)
  const { app, scope, bind } = setupFileReads()
  try {
    const { fileUrl, fileMeta } = bind()
    await expect(
      Promise.all([fileUrl.promise.value, fileMeta.promise.value])
    ).resolves.toEqual([null, null])
    expect(fileUrl.url.value).toBeUndefined()
    expect(fileMeta.metadata.value).toBeUndefined()
    expect(useSSRInitialState(undefined, firebaseApp, app).s).toEqual({})
  } finally {
    scope.stop()
  }
})

it.each([
  missingObject,
  Object.assign(new Error('Signed out'), { code: 'storage/unauthenticated' }),
])('clears hydrated URL and metadata on $code', async (error) => {
  url.mockReset().mockResolvedValueOnce('cached').mockRejectedValueOnce(error)
  metadata
    .mockReset()
    .mockResolvedValueOnce({ name: 'cached' })
    .mockRejectedValueOnce(error)
  const { app, scope, bind } = setupFileReads()
  try {
    bind()
    await usePendingPromises(firebaseApp, app)
    const { fileUrl, fileMeta } = bind()
    expect(fileUrl.url.value).toBe('cached')
    expect(fileMeta.metadata.value).toEqual({ name: 'cached' })
    await Promise.all([fileUrl.promise.value, fileMeta.promise.value])
    expect(fileUrl.url.value).toBeNull()
    expect(fileMeta.metadata.value).toBeNull()
    expect(useSSRInitialState(undefined, firebaseApp, app).s).toEqual({})
  } finally {
    scope.stop()
  }
})

it('does not cache the previous file URL or metadata under a new file that fails to load', async () => {
  const next = storageRef(storage, 'ssr/missing.png')
  const selected = shallowRef<typeof source | null>(source)
  url
    .mockReset()
    .mockResolvedValueOnce('first-url')
    .mockRejectedValueOnce(new Error('not-found'))
  metadata
    .mockReset()
    .mockResolvedValueOnce({ name: 'first-meta' })
    .mockRejectedValueOnce(new Error('not-found'))

  const { binding, state, pending } = setup(() => ({
    fileUrl: useStorageFileUrl(() => selected.value),
    fileMeta: useStorageFileMetadata(() => selected.value),
  }))
  await Promise.all([
    binding.fileUrl.promise.value,
    binding.fileMeta.promise.value,
  ])

  selected.value = next
  await nextTick()
  await expect(pending()).resolves.toEqual([
    [next.toString(), null],
    ['m ' + next.toString(), null],
  ])
  expect(state[next.toString()]).toBeNull()
  expect(state['m ' + next.toString()]).toBeNull()
  expect(state[source.toString()]).toBe('first-url')
  expect(state['m ' + source.toString()]).toEqual({ name: 'first-meta' })
})

it('unregisters pending SSR reads when the storage ref is cleared to null', async () => {
  let resolveUrl!: (value: string) => void
  let resolveMeta!: (value: { name: string }) => void
  url.mockReset().mockReturnValueOnce(
    new Promise<string>((resolve) => {
      resolveUrl = resolve
    })
  )
  metadata.mockReset().mockReturnValueOnce(
    new Promise<{ name: string }>((resolve) => {
      resolveMeta = resolve
    })
  )

  const selected = shallowRef<typeof source | null>(source)
  const { state, pending } = setup(() => ({
    fileUrl: useStorageFileUrl(() => selected.value),
    fileMeta: useStorageFileMetadata(() => selected.value),
  }))

  selected.value = null
  await nextTick()
  await expect(pending()).resolves.toEqual([])
  resolveUrl('late-url')
  resolveMeta({ name: 'late-meta' })
  await nextTick()
  expect(state).toEqual({})
})
