import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, effectScope } from 'vue'
import { ref as storageRef, uploadString } from 'firebase/storage'
import {
  useStorageFile,
  useStorageFileMetadata,
  useStorageFileUrl,
} from '../../src'
import { setupStorageRefs, storage, tds } from '../utils'

tds(() => {
  const { upload } = useStorageFile(null)
  upload(new Blob())
  upload(new Uint8Array(1))
  upload(new ArrayBuffer(1))
  // @ts-expect-error: a missing file is not an upload
  upload(null)
  // @ts-expect-error: upload accepts binary data
  upload('file.txt')
})

function inScope<T>(fn: () => T) {
  const scope = effectScope()
  const result = createApp({}).runWithContext(() => scope.run(fn)!)
  return { result, stop: () => scope.stop() }
}

describe('Storage file bindings', () => {
  const { storageRef: testRef } = setupStorageRefs()
  const stops: Array<() => void> = []
  afterEach(() => {
    stops.splice(0).forEach((stop) => stop())
    vi.restoreAllMocks()
  })

  function bind<T>(fn: () => T) {
    const { result, stop } = inScope(fn)
    stops.push(stop)
    return result
  }

  it('keeps the URL empty when the file does not exist', async () => {
    const { url, promise } = bind(() =>
      useStorageFileUrl(testRef('missing.txt'))
    )
    await expect(promise.value).resolves.toBeNull()
    expect(url.value).toBeUndefined()
  })

  it('warns when updating metadata without a file', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { update } = bind(() => useStorageFileMetadata(null))
    await expect(update({ contentType: 'text/plain' })).resolves.toBeNull()
    expect(warn).toHaveBeenCalledWith(
      '[VueFire]: "update()" called with no storage source.'
    )
  })

  it('refreshes the URL and the metadata together', async () => {
    // upload first: the test DOM caches a 404 read of the same path
    const file = testRef('refresh.txt')
    await uploadString(file, 'refreshed', 'raw')
    const binding = bind(() => useStorageFile(file))
    await expect(binding.refresh()).resolves.toEqual([
      expect.stringContaining('refresh.txt'),
      expect.objectContaining({ size: 9 }),
    ])
    expect(binding.url.value).toContain('refresh.txt')
    expect(binding.metadata.value).toMatchObject({ size: 9 })
  })

  it('cancels the previous upload when a new one starts', async () => {
    const binding = bind(() => useStorageFile(testRef('replaced.txt')))
    const first = binding.upload(new Uint8Array(512 * 1024))!
    const firstTask = binding.uploadTask.value
    const second = binding.upload(new Uint8Array([1, 2, 3]))!

    await expect(first).rejects.toMatchObject({ code: 'storage/canceled' })
    expect(firstTask?.snapshot.state).toBe('canceled')
    // the canceled task does not report its error on the new upload
    expect(binding.uploadError.value).toBeNull()

    await second
    expect(binding.uploadError.value).toBeNull()
    expect(binding.metadata.value).toMatchObject({ size: 3 })
  })

  it('exposes the error of a rejected upload', async () => {
    // storage.rules deny everything outside tests/
    const binding = bind(() =>
      useStorageFile(storageRef(storage, 'private/denied.txt'))
    )
    await expect(binding.upload(new Uint8Array([1]))).rejects.toMatchObject({
      code: 'storage/unauthorized',
    })
    expect(binding.uploadError.value).toMatchObject({
      code: 'storage/unauthorized',
    })
    expect(binding.uploadTask.value).toBeNull()
  })
})
