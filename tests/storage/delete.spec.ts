import { expect, it, onTestFinished } from 'vitest'
import { createApp, effectScope, nextTick, shallowRef } from 'vue'
import { deleteObject, listAll, uploadString } from 'firebase/storage'
import {
  usePendingPromises,
  useSSRInitialState,
  useStorageFile,
} from '../../src'
import { firebaseApp, setupStorageRefs } from '../utils'

const { storageRef: testRef } = setupStorageRefs()

function bind(source: Parameters<typeof useStorageFile>[0]) {
  const scope = effectScope()
  onTestFinished(() => scope.stop())
  return createApp({}).runWithContext(
    () => scope.run(() => useStorageFile(source))!
  )
}

it('deletes the stored file and clears the upload state', async () => {
  const file = testRef('delete.txt')
  const binding = bind(file)
  await binding.upload(new Uint8Array([1, 2, 3]))
  expect(binding.snapshot.value).toBeTruthy()
  expect(binding.metadata.value?.size).toBe(3)
  await binding.deleteObject()
  const { items } = await listAll(file.parent!)
  expect(items.map((item) => item.name)).not.toContain(file.name)
  expect(binding.metadata.value).toBeNull()
  expect(binding.url.value).toBeNull()
  expect(binding.snapshot.value).toBeNull()
  expect(binding.uploadProgress.value).toBeNull()
})

it('keeps the current values when deletion fails', async () => {
  const file = testRef('already-deleted.txt')
  await uploadString(file, 'keep', 'raw')
  const binding = bind(file)
  await binding.refresh()
  const url = binding.url.value
  const metadata = binding.metadata.value
  expect(metadata?.size).toBe(4)
  await deleteObject(file)
  await expect(binding.deleteObject()).rejects.toMatchObject({
    code: 'storage/object-not-found',
  })
  expect(binding.url.value).toBe(url)
  expect(binding.metadata.value).toBe(metadata)
})

it('removes deleted URLs and metadata from the SSR payload', async () => {
  const file = testRef('delete-ssr.txt')
  await uploadString(file, 'ssr', 'raw')
  const binding = bind(file)
  await usePendingPromises(firebaseApp)
  const state = useSSRInitialState(undefined, firebaseApp).s
  const key = file.toString()
  expect(state[key]).toContain(file.name)
  expect(state['m ' + key]).toMatchObject({ name: file.name })
  await binding.deleteObject()
  expect(state[key]).toBeUndefined()
  expect(state['m ' + key]).toBeUndefined()
})

it('rejects deletion during an upload without interrupting it', async () => {
  const binding = bind(testRef('uploading.txt'))
  const upload = binding.upload(new Uint8Array([1, 2, 3]))
  await expect(binding.deleteObject()).rejects.toThrow('Wait for the upload')
  await upload
  expect(binding.metadata.value).toMatchObject({ size: 3 })
})

it('keeps a newly selected file when the previous deletion finishes', async () => {
  const first = testRef('remove-first.txt')
  const second = testRef('keep-second.txt')
  await uploadString(first, 'a', 'raw')
  await uploadString(second, 'bb', 'raw')
  const source = shallowRef(first)
  const binding = bind(source)
  const deletion = binding.deleteObject()
  source.value = second
  await nextTick()
  await binding.refresh()
  await deletion
  expect(binding.metadata.value?.name).toBe(second.name)
  expect(binding.url.value).toContain(second.name)
})

it('does nothing when deleting without a selected file', async () => {
  const binding = bind(null)
  await expect(binding.deleteObject()).resolves.toBeUndefined()
})
