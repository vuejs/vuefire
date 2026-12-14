import { mount } from '@vue/test-utils'
import { it, describe, expect } from 'vitest'
import { uploadString } from 'firebase/storage'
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
})
