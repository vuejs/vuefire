import { mount } from '@vue/test-utils'
import { it, describe, expect, onTestFinished } from 'vitest'
import { deleteObject, listAll, uploadString } from 'firebase/storage'
import {
  createApp,
  defineComponent,
  effectScope,
  nextTick,
  shallowRef,
} from 'vue'
import {
  usePendingPromises,
  useSSRInitialState,
  useStorageFileMetadata,
  useStorageFile,
  useStorageFileUrl,
} from '../../src'
import { firebaseApp, setupStorageRefs } from '../utils'

describe('Storage', () => {
  const { storageRef } = setupStorageRefs()

  it('ignores reads, metadata updates and upload completion after disposal', async () => {
    const app = createApp({})
    const file = storageRef('disposed.jpg')
    await uploadString(file, 'before', 'raw')
    const scope = effectScope()
    const [binding, info, read] = app.runWithContext(
      () =>
        scope.run(
          () =>
            [
              useStorageFile(storageRef('disposed-upload.jpg')),
              useStorageFileMetadata(file),
              useStorageFileUrl(file),
            ] as const
        )!
    )
    const update = info.update({ contentType: 'text/plain' })
    const upload = binding.upload(new Uint8Array([1, 2, 3]))
    expect(binding.uploadTask.value).toBeTruthy()
    scope.stop()
    const snapshot = binding.snapshot.value
    await Promise.all([read.promise.value, update, upload])
    expect(read.url.value).toBeFalsy()
    expect(info.metadata.value).toBeFalsy()
    expect(binding.metadata.value).toBeNull()
    expect(binding.uploadTask.value).toBeNull()
    expect(binding.snapshot.value).toBe(snapshot)
    expect(binding.url.value).toBeNull()
  })

  it('detaches an in-flight upload when the selected file changes', async () => {
    const source = shallowRef(storageRef('previous.jpg'))
    const scope = effectScope()
    const binding = createApp({}).runWithContext(
      () => scope.run(() => useStorageFile(() => source.value))!
    )
    try {
      const upload = binding.upload(new Uint8Array([1, 2, 3]))
      source.value = storageRef('next.jpg')
      await nextTick()
      expect(binding.uploadTask.value).toBeNull()
      await upload
      expect(binding.snapshot.value).toBeNull()
      expect(binding.metadata.value).toBeNull()
    } finally {
      scope.stop()
    }
  })

  it('resolves empty metadata when no file is selected', async () => {
    const binding = createApp({}).runWithContext(() =>
      useStorageFileMetadata(null)
    )
    await expect(binding.promise.value).resolves.toBeNull()
    expect(binding.metadata.value).toBeNull()
  })

  it('hydrates the URL and metadata of the same file independently', async () => {
    const file = storageRef('avatar.jpg')
    await uploadString(file, 'test', 'raw')
    const app = createApp({})
    const binding = app.runWithContext(() => useStorageFile(file))
    await usePendingPromises(firebaseApp)

    const state = useSSRInitialState(undefined, firebaseApp).s
    expect(state[file.toString()]).toBe(binding.url.value)
    expect(state['m ' + file.toString()]).toMatchObject({ name: 'avatar.jpg' })

    const hydrated = app.runWithContext(() => useStorageFile(file))
    expect(hydrated.url.value).toBe(binding.url.value)
    expect(hydrated.metadata.value).toMatchObject({ name: 'avatar.jpg' })
    await usePendingPromises(firebaseApp)
  })

  it('generates a URL', async () => {
    const objectRef = storageRef('my-text')
    await uploadString(objectRef, 'test', 'raw')
    const wrapper = mount(
      defineComponent({
        template: 'no',
        setup() {
          const { url, promise } = useStorageFileUrl(objectRef)

          return { url, promise }
        },
      })
    )

    await wrapper.vm.promise

    expect(wrapper.vm.url).toBeTypeOf('string')
    expect(new URL(wrapper.vm.url!).host).toBe('127.0.0.1:9199')
    expect(decodeURIComponent(new URL(wrapper.vm.url!).pathname)).toContain(
      objectRef.fullPath
    )
  })

  it('generates the metadata', async () => {
    const objectRef = storageRef('my-url.jpg')
    await uploadString(objectRef, 'test', 'raw')
    const wrapper = mount(
      defineComponent({
        template: 'no',
        setup() {
          const { metadata, promise } = useStorageFileMetadata(objectRef)

          return { metadata, promise }
        },
      })
    )

    await wrapper.vm.promise

    expect(wrapper.vm.metadata).toBeTypeOf('object')
    expect(wrapper.vm.metadata).toMatchObject({
      name: 'my-url.jpg',
    })
  })

  it('can create upload tasks', async () => {
    const objectRef = storageRef('my-url.jpg')
    await uploadString(objectRef, 'test', 'raw')
    const wrapper = mount(
      defineComponent({
        template: 'no',
        setup() {
          const { uploadTask, upload, uploadProgress } =
            useStorageFile(objectRef)

          return { uploadTask, upload, uploadProgress }
        },
      })
    )

    await nextTick()

    expect(wrapper.vm.uploadTask).toBeFalsy()
    expect(wrapper.vm.uploadProgress).toBe(null)

    // add a task
    const p = wrapper.vm.upload(new Uint8Array([0x48, 0x65]))
    expect(wrapper.vm.uploadTask).toBeTruthy()
    expect(wrapper.vm.uploadProgress).toBeTypeOf('number')

    await p
    expect(wrapper.vm.uploadTask).toBeFalsy()
    expect(wrapper.vm.uploadProgress).toBe(1) // 100%
  })

  describe('deleteObject', () => {
    function bind(source: Parameters<typeof useStorageFile>[0]) {
      const scope = effectScope()
      onTestFinished(() => scope.stop())
      return createApp({}).runWithContext(
        () => scope.run(() => useStorageFile(source))!
      )
    }

    it('deletes the stored file and clears the upload state', async () => {
      const file = storageRef('delete.txt')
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

    it('blocks replacement uploads and duplicate deletes until deletion finishes', async () => {
      const file = storageRef('replace.txt')
      await uploadString(file, 'old', 'raw')
      const binding = bind(file)
      const deletion = binding.deleteObject()
      const data = new Uint8Array([1, 2])
      await Promise.all([
        expect(binding.upload(data)).rejects.toThrow('Wait for the deletion'),
        expect(binding.deleteObject()).rejects.toThrow('Wait for the deletion'),
        deletion,
      ])
      await binding.upload(data)
      expect(binding.metadata.value?.size).toBe(2)
    })

    it('keeps the current values when deletion fails', async () => {
      const file = storageRef('already-deleted.txt')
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
      await binding.upload(new Uint8Array([1]))
      expect(binding.metadata.value?.size).toBe(1)
    })

    it('removes deleted URLs and metadata from the SSR payload', async () => {
      const file = storageRef('delete-ssr.txt')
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
      const binding = bind(storageRef('uploading.txt'))
      const upload = binding.upload(new Uint8Array([1, 2, 3]))
      await expect(binding.deleteObject()).rejects.toThrow(
        'Wait for the upload'
      )
      await upload
      expect(binding.metadata.value).toMatchObject({ size: 3 })
    })

    it.each(['replace', 'clear'])(
      'cancels a paused upload on %s and allows deletion',
      async (action) => {
        const file = storageRef('paused-' + action + '.txt')
        await uploadString(file, 'old', 'raw')
        const source = shallowRef<typeof file | null>(file)
        const binding = bind(source)
        const upload = binding
          .upload(new Uint8Array([1]))!
          .catch((error) => error)
        const task = binding.uploadTask.value!
        expect(task.pause()).toBe(true)
        await expect.poll(() => task.snapshot.state).toBe('paused')

        if (action === 'replace') {
          await binding.upload(new Uint8Array([2]))
        } else {
          source.value = null
          await nextTick()
          source.value = file
          await nextTick()
        }
        await expect.poll(() => task.snapshot.state).toBe('canceled')
        expect(await upload).toMatchObject({ code: 'storage/canceled' })
        await binding.deleteObject()
        expect(binding.metadata.value).toBeNull()
      }
    )

    it('waits for a detached upload after reselecting the same path', async () => {
      const file = storageRef('reselected.txt')
      const source = shallowRef(file)
      const binding = bind(source)
      const upload = binding.upload(new Uint8Array([1, 2, 3]))
      source.value = storageRef('other.txt')
      await nextTick()
      source.value = storageRef(file.name)
      await nextTick()
      expect(binding.uploadTask.value).toBeNull()
      await expect(binding.deleteObject()).rejects.toThrow(
        'Wait for the upload'
      )
      await upload
      await binding.deleteObject()
      expect(binding.url.value).toBeNull()
      expect(binding.metadata.value).toBeNull()
    })

    it('keeps a newly selected file when the previous deletion finishes', async () => {
      const first = storageRef('remove-first.txt')
      const second = storageRef('keep-second.txt')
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
  })
})
