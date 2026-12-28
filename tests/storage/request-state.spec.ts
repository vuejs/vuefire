import {
  deleteObject,
  getDownloadURL,
  getMetadata,
  getStorage,
  ref as storageRef,
  updateMetadata,
  uploadBytesResumable,
} from 'firebase/storage'
import { createApp, effectScope, nextTick, shallowRef, watch } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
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
  uploadBytesResumable: vi.fn(),
}))

const source = storageRef(storage, 'state/profile.png')
const next = storageRef(storage, 'state/next.png')
const getUrl = vi.mocked(getDownloadURL)
const getInfo = vi.mocked(getMetadata) as ReturnType<typeof vi.fn>
const updated = vi.mocked(updateMetadata) as ReturnType<typeof vi.fn>
const upload = vi.mocked(uploadBytesResumable) as ReturnType<typeof vi.fn>

const missing = Object.assign(new Error('missing'), {
  code: 'storage/object-not-found',
})
const denied = Object.assign(new Error('denied'), {
  code: 'storage/unauthorized',
})
const offline = Object.assign(new Error('offline'), {
  code: 'storage/retry-limit-exceeded',
})

const scopes: Array<{ stop: () => void }> = []
afterEach(() => {
  scopes.splice(0).forEach((scope) => scope.stop())
  vi.resetAllMocks()
})

function setup<T>(use: () => T, initial?: Record<string, unknown>) {
  const app = createApp({}).use(VueFire, { firebaseApp })
  const state = useSSRInitialState(
    initial && { f: {}, r: {}, u: {}, s: initial as Record<string, string> },
    firebaseApp,
    app
  ).s
  const scope = effectScope()
  scopes.push(scope)
  return {
    scope,
    state,
    binding: app.runWithContext(() => scope.run(use)!),
    collect: () => usePendingPromises(firebaseApp, app),
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe.each([
  {
    name: 'useStorageFileUrl()',
    use: useStorageFileUrl,
    read: getUrl as ReturnType<typeof vi.fn>,
    prefix: '',
  },
  {
    name: 'useStorageFileMetadata()',
    use: useStorageFileMetadata,
    read: getInfo,
    prefix: 'm ',
  },
])('$name request state', ({ use, read, prefix }) => {
  it('is pending until the first request succeeds', async () => {
    read.mockResolvedValueOnce('first')
    const { binding } = setup(() => use(source))
    expect(binding.pending.value).toBe(true)
    expect(binding.error.value).toBeUndefined()
    await binding.promise.value
    expect(binding.pending.value).toBe(false)
    expect(binding.error.value).toBeUndefined()
  })

  it.each([missing, denied, offline])(
    'exposes a failed request ($code) and still resolves to null',
    async (reason) => {
      read.mockRejectedValueOnce(reason)
      const { binding } = setup(() => use(source))
      await expect(binding.promise.value).resolves.toBeNull()
      expect(binding.pending.value).toBe(false)
      expect(binding.error.value).toBe(reason)
    }
  )

  it('clears the error when retrying', async () => {
    read.mockRejectedValueOnce(offline).mockResolvedValueOnce('second')
    const { binding } = setup(() => use(source))
    await binding.promise.value
    const retry = binding.refresh()
    expect(binding.pending.value).toBe(true)
    expect(binding.error.value).toBeUndefined()
    await retry
    expect(binding.pending.value).toBe(false)
  })

  it('ignores a superseded failure', async () => {
    const first = deferred<never>()
    const second = deferred<string>()
    read.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    const selected = shallowRef(source)
    const { binding } = setup(() => use(selected))
    const superseded = binding.promise.value
    selected.value = next
    await nextTick()
    first.reject(offline)
    await superseded
    expect(binding.pending.value).toBe(true)
    expect(binding.error.value).toBeUndefined()
    second.resolve('second')
    await binding.promise.value
    expect(binding.pending.value).toBe(false)
  })

  it('is idle without a file', async () => {
    const selected = shallowRef<typeof source | null>(null)
    const { binding } = setup(() => use(selected))
    expect(binding.pending.value).toBe(false)
    read.mockReturnValueOnce(new Promise(() => {}))
    selected.value = source
    await nextTick()
    expect(binding.pending.value).toBe(true)
    selected.value = null
    await nextTick()
    expect(binding.pending.value).toBe(false)
  })

  it('does not report a hydrated file as pending', async () => {
    const reads = [deferred<string>(), deferred<string>()]
    read
      .mockReturnValueOnce(reads[0]!.promise)
      .mockReturnValueOnce(reads[1]!.promise)
    const { binding } = setup(() => use(source), {
      [prefix + source.toString()]: 'hydrated',
    })
    expect(binding.pending.value).toBe(false)
    reads[0]!.resolve('first')
    await binding.promise.value
    void binding.refresh()
    expect(binding.pending.value).toBe(true)
  })

  it('stops pending after disposal', async () => {
    read.mockReturnValue(new Promise(() => {}))
    const { binding, scope } = setup(() => use(source))
    scope.stop()
    expect(binding.pending.value).toBe(false)
    void binding.refresh()
    expect(binding.pending.value).toBe(false)
  })

  it('stays idle when a watcher stops the binding as a retry starts', async () => {
    read
      .mockRejectedValueOnce(offline)
      .mockReturnValueOnce(new Promise(() => {}))
    const { binding, scope } = setup(() => use(source))
    await binding.promise.value
    watch(binding.error, () => scope.stop(), { flush: 'sync' })
    void binding.refresh()
    expect(binding.pending.value).toBe(false)
  })

  it('keeps a newer read started synchronously when pending changes', async () => {
    read
      .mockResolvedValueOnce('initial')
      .mockResolvedValueOnce('stale')
      .mockResolvedValueOnce('latest')
    const { binding, collect, state } = setup(() => use(source))
    await binding.promise.value
    const stop = watch(
      binding.pending,
      () => {
        stop()
        void binding.refresh()
      },
      { flush: 'sync' }
    )
    const first = binding.refresh()
    await expect(first).resolves.toBeNull()
    await expect(binding.promise.value).resolves.toBe('latest')
    await collect()
    expect(state[prefix + source.toString()]).toBe('latest')
    expect(binding.pending.value).toBe(false)
  })

  it('keeps the state of a request started by a synchronous watcher', async () => {
    read
      .mockRejectedValueOnce(offline)
      .mockReturnValueOnce(new Promise(() => {}))
    const { binding } = setup(() => use(source))
    const stop = watch(
      binding.error,
      () => {
        stop()
        void binding.refresh()
      },
      { flush: 'sync' }
    )
    await binding.promise.value
    await nextTick()
    expect(binding.error.value).toBeUndefined()
    expect(binding.pending.value).toBe(true)
  })
})

describe('useStorageFileMetadata() updates', () => {
  it('keeps the latest update while the superseded update still rejects', async () => {
    getInfo.mockResolvedValueOnce({ name: 'first' })
    updated
      .mockRejectedValueOnce(denied)
      .mockResolvedValueOnce({ name: 'latest' })
    const { binding } = setup(() => useStorageFileMetadata(source))
    await binding.promise.value
    const stop = watch(
      binding.pending,
      () => {
        stop()
        void binding.update({ contentType: 'image/png' })
      },
      { flush: 'sync' }
    )
    await expect(binding.update({ contentType: 'text/plain' })).rejects.toBe(
      denied
    )
    await expect(binding.promise.value).resolves.toEqual({ name: 'latest' })
    expect(binding.error.value).toBeUndefined()
    expect(binding.pending.value).toBe(false)
  })

  it('covers updates and keeps rejecting them', async () => {
    getInfo.mockResolvedValueOnce({ name: 'first' })
    const { binding } = setup(() => useStorageFileMetadata(source))
    await binding.promise.value
    updated.mockRejectedValueOnce(denied)
    const update = binding.update({ contentType: 'text/plain' })
    expect(binding.pending.value).toBe(true)
    await expect(update).rejects.toBe(denied)
    expect(binding.pending.value).toBe(false)
    expect(binding.error.value).toBe(denied)
    expect(binding.metadata.value).toEqual({ name: 'first' })

    updated.mockResolvedValueOnce({ name: 'second' })
    await binding.update({ contentType: 'text/plain' })
    expect(binding.error.value).toBeUndefined()
    expect(binding.pending.value).toBe(false)
  })
})

describe('useStorageFile() request state', () => {
  function mockUpload(metadata: object, ready = Promise.resolve()) {
    const snapshot = { metadata, state: 'success' }
    upload.mockReturnValueOnce(
      Object.assign(
        ready.then(() => snapshot),
        {
          snapshot,
          on: () => () => {},
          cancel: () => true,
        }
      )
    )
  }

  it('reports the URL and the metadata separately', async () => {
    const info = deferred<object>()
    getUrl.mockRejectedValueOnce(missing)
    getInfo.mockReturnValueOnce(info.promise)
    const { binding } = setup(() => useStorageFile(source))
    expect(binding.urlPending.value).toBe(true)
    await vi.waitFor(() => expect(binding.urlPending.value).toBe(false))
    expect(binding.urlError.value).toBe(missing)
    expect(binding.metadataPending.value).toBe(true)
    expect(binding.metadataError.value).toBeUndefined()
    info.resolve({ name: 'first' })
    await vi.waitFor(() => expect(binding.metadataPending.value).toBe(false))
  })

  it('resets the upload state without starting a task when no file is selected', () => {
    const { binding } = setup(() => useStorageFile(null))
    expect(binding.upload(new Uint8Array([1]))).toBeUndefined()
    expect(upload).not.toHaveBeenCalled()
    expect(binding.uploadTask.value).toBeNull()
    expect(binding.snapshot.value).toBeNull()
    expect(binding.uploadError.value).toBeNull()
  })

  it('clears earlier errors when uploading a missing file', async () => {
    getUrl.mockRejectedValueOnce(missing).mockResolvedValueOnce('uploaded')
    getInfo.mockRejectedValueOnce(missing)
    const { binding } = setup(() => useStorageFile(source))
    await vi.waitFor(() => expect(binding.metadataError.value).toBe(missing))
    mockUpload({ name: 'new' })
    const task = binding.upload(new Uint8Array([1]))
    expect(binding.urlError.value).toBeUndefined()
    expect(binding.metadataError.value).toBeUndefined()
    await task
    await vi.waitFor(() => expect(binding.url.value).toBe('uploaded'))
    expect(binding.urlPending.value).toBe(false)
    expect(binding.metadata.value).toEqual({ name: 'new' })
  })

  it.each(['urlError', 'metadataError'] as const)(
    'blocks deletion when a synchronous watcher sees %s clear on upload',
    async (field) => {
      getUrl.mockRejectedValueOnce(missing).mockResolvedValueOnce('uploaded')
      getInfo.mockRejectedValueOnce(missing)
      const { binding, collect } = setup(() => useStorageFile(source))
      await collect()
      let deletion!: Promise<void>
      const stop = watch(
        binding[field],
        () => {
          stop()
          deletion = binding.deleteObject()
        },
        { flush: 'sync' }
      )
      mockUpload({ name: 'new' })
      const uploading = binding.upload(new Uint8Array([1]))
      await expect(deletion).rejects.toThrow('Wait for the upload')
      expect(deleteObject).not.toHaveBeenCalled()
      await uploading
    }
  )

  it.each([
    { from: 'an empty', initial: undefined },
    {
      from: 'a hydrated',
      initial: { ['m ' + source.toString()]: { name: 'old' } },
    },
  ])(
    'ignores a metadata read from $from binding that ends after the upload',
    async ({ initial }) => {
      const early = deferred<never>()
      const late = deferred<object>()
      getUrl.mockResolvedValue('uploaded')
      getInfo
        .mockReturnValueOnce(early.promise)
        .mockReturnValueOnce(late.promise)
      const { binding } = setup(() => useStorageFile(source), initial)
      mockUpload({ name: 'new' })
      await binding.upload(new Uint8Array([1]))
      expect(binding.metadata.value).toEqual({ name: 'new' })
      early.reject(missing)
      await early.promise.catch(() => {})
      await nextTick()
      expect(binding.metadata.value).toEqual({ name: 'new' })
      expect(binding.metadataError.value).toBeUndefined()
      late.resolve({ name: 'current' })
      await vi.waitFor(() =>
        expect(binding.metadata.value).toEqual({ name: 'current' })
      )
      expect(binding.metadataError.value).toBeUndefined()
      expect(binding.metadataPending.value).toBe(false)
    }
  )

  it.each(['saves', 'fails'])(
    'reports an update that %s after the upload',
    async (outcome) => {
      const change = deferred<object>()
      getUrl.mockResolvedValue('uploaded')
      getInfo.mockResolvedValueOnce({ name: 'old' })
      updated.mockReturnValueOnce(change.promise)
      const { binding } = setup(() => useStorageFile(source))
      await vi.waitFor(() => expect(binding.metadata.value).toBeTruthy())
      const update = binding.updateMetadata({ contentType: 'text/plain' })
      mockUpload({ name: 'new' })
      await binding.upload(new Uint8Array([1]))
      expect(binding.metadataPending.value).toBe(true)
      if (outcome === 'saves') {
        change.resolve({ name: 'changed' })
        await expect(update).resolves.toEqual({ name: 'changed' })
        expect(binding.metadata.value).toEqual({ name: 'changed' })
      } else {
        change.reject(offline)
        await expect(update).rejects.toBe(offline)
        expect(binding.metadata.value).toEqual({ name: 'new' })
        expect(binding.metadataError.value).toBe(offline)
      }
      expect(binding.metadataPending.value).toBe(false)
      expect(getInfo).toHaveBeenCalledTimes(1)
    }
  )

  it('preserves a failed metadata update throughout an upload', async () => {
    getUrl.mockResolvedValue('uploaded')
    getInfo.mockResolvedValueOnce({ name: 'old' })
    updated.mockRejectedValueOnce(denied)
    const { binding, collect } = setup(() => useStorageFile(source))
    await collect()
    await expect(
      binding.updateMetadata({ contentType: 'text/plain' })
    ).rejects.toBe(denied)

    mockUpload({ name: 'new' })
    const uploading = binding.upload(new Uint8Array([1]))
    expect(binding.metadataError.value).toBe(denied)
    await uploading
    expect(binding.metadataError.value).toBe(denied)
  })

  it('preserves a newer update error when an upload finishes', async () => {
    getUrl.mockResolvedValue('uploaded')
    getInfo.mockResolvedValueOnce({ name: 'old' })
    const { binding } = setup(() => useStorageFile(source))
    await vi.waitFor(() => expect(binding.metadataPending.value).toBe(false))
    const task = deferred<void>()
    mockUpload({ name: 'new' }, task.promise)
    const uploading = binding.upload(new Uint8Array([1]))
    updated.mockRejectedValueOnce(denied)
    await expect(
      binding.updateMetadata({ contentType: 'text/plain' })
    ).rejects.toBe(denied)
    task.resolve()
    await uploading
    expect(binding.metadataError.value).toBe(denied)
    expect(binding.metadataPending.value).toBe(false)
  })

  it('keeps an upload started synchronously when the task changes', async () => {
    getUrl.mockResolvedValue('url')
    getInfo.mockResolvedValueOnce({ name: 'old' })
    const { binding, collect } = setup(() => useStorageFile(source))
    await collect()
    mockUpload({ name: 'first' })
    mockUpload({ name: 'second' })
    let second: ReturnType<typeof binding.upload>
    const stop = watch(
      binding.uploadTask,
      () => {
        stop()
        second = binding.upload(new Uint8Array([2]))
      },
      { flush: 'sync' }
    )
    const first = binding.upload(new Uint8Array([1]))
    expect(binding.snapshot.value?.metadata.name).toBe('second')
    await Promise.all([first, second])
    expect(binding.metadata.value?.name).toBe('second')
    expect(getUrl).toHaveBeenCalledTimes(2)
  })

  it.each(['before', 'during'])(
    'keeps the new file refresh started %s upload completion',
    async (when) => {
      const url = deferred<string>()
      const info = deferred<object>()
      getUrl.mockResolvedValueOnce('old').mockReturnValueOnce(url.promise)
      getInfo
        .mockResolvedValueOnce({ name: 'old' })
        .mockReturnValueOnce(info.promise)
      let selected = source
      const { binding, collect } = setup(() => useStorageFile(() => selected))
      await collect()
      mockUpload({ name: 'uploaded' })
      const uploading = binding.upload(new Uint8Array([1]))
      let refreshing!: ReturnType<typeof binding.refresh>
      function switchFile() {
        selected = next
        refreshing = binding.refresh()
      }
      if (when === 'before') switchFile()
      else watch(binding.metadata, switchFile, { flush: 'sync', once: true })
      await uploading
      if (when === 'before') expect(binding.metadata.value).toBeNull()
      expect(getUrl).toHaveBeenCalledTimes(2)
      expect(getInfo).toHaveBeenCalledTimes(2)
      url.resolve('next')
      info.resolve({ name: 'next' })
      await expect(refreshing).resolves.toEqual(['next', { name: 'next' }])
      expect(binding.url.value).toBe('next')
      expect(binding.metadata.value).toEqual({ name: 'next' })
    }
  )

  it('ignores an upload after switching Storage instances at the same path', async () => {
    const other = getStorage(firebaseApp, 'gs://' + source.bucket)
    expect(other).not.toBe(storage)
    let selected = storage
    getUrl
      .mockResolvedValueOnce('old')
      .mockResolvedValueOnce('other')
      .mockResolvedValue('stale')
    getInfo
      .mockResolvedValueOnce({ name: 'old' })
      .mockResolvedValueOnce({ name: 'other' })
    const { binding, collect } = setup(() =>
      useStorageFile(() => storageRef(selected, source.fullPath))
    )
    await collect()
    const task = deferred<void>()
    mockUpload({ name: 'uploaded' }, task.promise)
    const uploading = binding.upload(new Uint8Array([1]))
    selected = other
    await binding.refresh()
    task.resolve()
    await uploading
    expect(binding.metadata.value?.name).toBe('other')
    expect(binding.url.value).toBe('other')
    expect(getUrl).toHaveBeenCalledTimes(2)
  })

  it.each(['urlPending', 'metadataPending', 'uploadTask'] as const)(
    'keeps an upload to the new file started synchronously when switching changes %s',
    async (field) => {
      getUrl.mockResolvedValue('old')
      getInfo.mockResolvedValue({ name: 'old' })
      const selected = shallowRef(source)
      const { binding, collect } = setup(() => useStorageFile(selected))
      await collect()
      mockUpload({ name: 'outgoing' }, new Promise(() => {}))
      void binding.upload(new Uint8Array([1]))
      const task = deferred<void>()
      mockUpload({ name: 'new' }, task.promise)
      let uploading: ReturnType<typeof binding.upload>
      watch(
        binding[field],
        () => {
          uploading = binding.upload(new Uint8Array([2]))
        },
        { flush: 'sync', once: true }
      )
      selected.value = next
      await nextTick()
      expect(upload).toHaveBeenCalledTimes(2)
      expect(upload.mock.lastCall![0]).toBe(next)
      expect(binding.uploadTask.value).toBeTruthy()
      expect(binding.snapshot.value?.metadata.name).toBe('new')
      getUrl.mockResolvedValue('uploaded')
      getInfo.mockResolvedValue({ name: 'new' })
      task.resolve()
      await uploading
      await vi.waitFor(() => expect(binding.url.value).toBe('uploaded'))
      expect(binding.metadata.value?.name).toBe('new')
      expect(binding.uploadTask.value).toBeNull()
    }
  )

  it('detaches an upload without cancelling it when switching files', async () => {
    getUrl.mockResolvedValue('url')
    getInfo.mockResolvedValue({ name: 'next' })
    const selected = shallowRef<typeof source | null>(source)
    const { binding } = setup(() => useStorageFile(selected))
    mockUpload({ name: 'first' }, new Promise(() => {}))
    void binding.upload(new Uint8Array([1]))
    const first = vi.spyOn(binding.uploadTask.value!, 'cancel')
    selected.value = next
    await nextTick()
    expect(binding.uploadTask.value).toBeNull()
    expect(binding.snapshot.value).toBeNull()
    expect(first).not.toHaveBeenCalled()
    mockUpload({ name: 'second' }, new Promise(() => {}))
    void binding.upload(new Uint8Array([2]))
    const second = vi.spyOn(binding.uploadTask.value!, 'cancel')
    selected.value = null
    await nextTick()
    expect(binding.uploadTask.value).toBeNull()
    expect(second).toHaveBeenCalledTimes(1)
  })

  it('keeps an upload when a new reference selects the same file', async () => {
    getUrl.mockRejectedValue(missing)
    getInfo.mockRejectedValue(missing)
    const selected = shallowRef(source)
    const { binding, collect } = setup(() => useStorageFile(selected))
    await collect()
    const task = deferred<void>()
    mockUpload({ name: 'new' }, task.promise)
    const uploading = binding.upload(new Uint8Array([1]))
    selected.value = storageRef(storage, source.fullPath)
    await vi.waitFor(() => expect(binding.metadataError.value).toBe(missing))
    expect(binding.uploadTask.value).toBeTruthy()
    getUrl.mockResolvedValue('uploaded')
    task.resolve()
    await uploading
    await vi.waitFor(() => expect(binding.url.value).toBe('uploaded'))
    expect(binding.metadata.value).toEqual({ name: 'new' })
    expect(binding.metadataError.value).toBeUndefined()
  })

  it.each(['finished', 'running'])(
    'keeps a refresh started when an upload publishes its metadata (earlier reads %s)',
    async (earlier) => {
      if (earlier === 'finished') {
        getUrl.mockResolvedValueOnce('old')
        getInfo.mockResolvedValueOnce({ name: 'old' })
      } else {
        getUrl.mockReturnValueOnce(new Promise(() => {}))
        getInfo.mockReturnValueOnce(new Promise(() => {}))
      }
      const { binding, collect } = setup(() => useStorageFile(source))
      if (earlier === 'finished') await collect()
      const task = deferred<void>()
      mockUpload({ name: 'new' }, task.promise)
      const uploading = binding.upload(new Uint8Array([1]))
      getUrl.mockResolvedValue('uploaded')
      getInfo.mockResolvedValue({ name: 'current' })
      let refreshing!: ReturnType<typeof binding.refresh>
      watch(
        binding.metadata,
        () => {
          refreshing = binding.refresh()
        },
        { flush: 'sync', once: true }
      )
      task.resolve()
      await uploading
      await expect(refreshing).resolves.toEqual([
        'uploaded',
        { name: 'current' },
      ])
      expect(getUrl).toHaveBeenCalledTimes(2)
      expect(getInfo).toHaveBeenCalledTimes(2)
    }
  )

  it('does not read the metadata again after a regular upload', async () => {
    getUrl.mockResolvedValue('uploaded')
    getInfo.mockResolvedValueOnce({ name: 'old' })
    const { binding } = setup(() =>
      useStorageFile(() => storageRef(storage, source.fullPath))
    )
    await vi.waitFor(() => expect(binding.metadata.value).toBeTruthy())
    mockUpload({ name: 'new' })
    await binding.upload(new Uint8Array([1]))
    expect(binding.metadata.value?.name).toBe('new')
    expect(getInfo).toHaveBeenCalledTimes(1)
  })

  it('is idle after deleting a file whose requests are still running', async () => {
    getUrl.mockReturnValueOnce(new Promise(() => {}))
    getInfo.mockReturnValueOnce(new Promise(() => {}))
    vi.mocked(deleteObject).mockResolvedValueOnce(undefined)
    const { binding } = setup(() => useStorageFile(source))
    await binding.deleteObject()
    expect(binding.urlPending.value).toBe(false)
    expect(binding.metadataPending.value).toBe(false)
  })

  it('keeps both reads started synchronously when deletion clears pending', async () => {
    getUrl
      .mockReturnValueOnce(new Promise(() => {}))
      .mockResolvedValueOnce('new')
    getInfo
      .mockReturnValueOnce(new Promise(() => {}))
      .mockResolvedValueOnce({ name: 'new' })
    vi.mocked(deleteObject).mockResolvedValueOnce(undefined)
    const { binding } = setup(() => useStorageFile(source))
    let refresh!: ReturnType<typeof binding.refresh>
    const stop = watch(
      binding.urlPending,
      () => {
        stop()
        refresh = binding.refresh()
      },
      { flush: 'sync' }
    )
    await binding.deleteObject()
    await expect(refresh).resolves.toEqual(['new', { name: 'new' }])
  })

  it.each([
    { field: 'url', to: 'the same file', target: source },
    { field: 'url', to: 'another file', target: next },
    { field: 'metadata', to: 'another file', target: next },
    { field: 'snapshot', to: 'another file', target: next },
  ] as const)(
    'keeps an upload to $to started synchronously when deletion clears $field',
    async ({ field, target }) => {
      getUrl.mockResolvedValue('old')
      getInfo.mockResolvedValue({ name: 'old' })
      vi.mocked(deleteObject).mockResolvedValueOnce(undefined)
      let selected = source
      const { binding, collect } = setup(() => useStorageFile(() => selected))
      await collect()
      mockUpload({ name: 'old' })
      await binding.upload(new Uint8Array([1]))
      await vi.waitFor(() => expect(binding.url.value).toBe('old'))
      mockUpload({ name: 'new' }, new Promise(() => {}))
      watch(
        binding[field],
        () => {
          selected = target
          void binding.upload(new Uint8Array([2]))
        },
        { flush: 'sync', once: true }
      )
      await binding.deleteObject()
      expect(upload).toHaveBeenCalledTimes(2)
      expect(binding.uploadTask.value).toBeTruthy()
      expect(binding.snapshot.value?.metadata.name).toBe('new')
      expect(binding.uploadError.value).toBeNull()
    }
  )

  it('keeps an upload to another file started before the deletion ends', async () => {
    getUrl.mockResolvedValue('old')
    getInfo.mockResolvedValue({ name: 'old' })
    const deletion = deferred<void>()
    vi.mocked(deleteObject).mockReturnValueOnce(deletion.promise)
    let selected = source
    const { binding, collect } = setup(() => useStorageFile(() => selected))
    await collect()
    const deleting = binding.deleteObject()
    selected = next
    mockUpload({ name: 'new' }, new Promise(() => {}))
    void binding.upload(new Uint8Array([1]))
    selected = source
    deletion.resolve()
    await deleting
    expect(binding.uploadTask.value).toBeTruthy()
    expect(binding.snapshot.value?.metadata.name).toBe('new')
  })
})

// The browser cannot tell why the server read failed, so apps should show
// errors after mounting.
it.each([
  { reason: missing, state: {}, pending: true },
  { reason: denied, state: {}, pending: true },
  { reason: offline, state: { [source.toString()]: null }, pending: false },
])(
  'hydrates without the error of a failed server read ($reason.code)',
  async ({ reason, state, pending }) => {
    getUrl
      .mockRejectedValueOnce(reason)
      .mockReturnValueOnce(new Promise(() => {}))
    const server = setup(() => useStorageFileUrl(source))
    await server.collect()
    expect(server.binding.error.value).toBe(reason)
    expect(server.state).toEqual(state)

    const { binding } = setup(() => useStorageFileUrl(source), {
      ...server.state,
    })
    expect(binding.pending.value).toBe(pending)
    expect(binding.error.value).toBeUndefined()
  }
)
