// @vitest-environment node
import { deleteApp, initializeApp } from 'firebase/app'
import { getDownloadURL, getStorage, ref } from 'firebase/storage'
import { createSSRApp, effectScope } from 'vue'
import { expect, it, vi } from 'vitest'
import {
  VueFire,
  usePendingPromises,
  useSSRInitialState,
  useStorageFileUrl,
} from '../../src'

vi.mock('firebase/storage', async (load) => ({
  ...(await load<typeof import('firebase/storage')>()),
  getDownloadURL: vi.fn(),
}))

it('isolates a first Storage read started after SSR rollback', async () => {
  const firebaseApp = initializeApp({
    storageBucket: 'demo-vuefire.appspot.com',
  })
  const file = ref(getStorage(firebaseApp), 'profile.png')
  const previous = createSSRApp({}).use(VueFire, { firebaseApp })
  const failed = createSSRApp({})
  const scope = effectScope()
  let selected = false
  let binding!: ReturnType<typeof useStorageFileUrl>
  const start = () => {
    binding = scope.run(() =>
      useStorageFileUrl(() => (selected ? file : null))
    )!
    throw new Error('module failed')
  }
  try {
    expect(() =>
      failed.use(VueFire, { firebaseApp, modules: [start] })
    ).toThrow('module failed')
    selected = true
    vi.mocked(getDownloadURL).mockResolvedValueOnce('fresh')
    void binding.refresh()
    await expect(usePendingPromises(firebaseApp, previous)).resolves.toEqual([])
    await expect(usePendingPromises(firebaseApp, failed)).resolves.toEqual([
      [file.toString(), 'fresh'],
    ])
  } finally {
    scope.stop()
    await deleteApp(firebaseApp)
  }
})

it('isolates a late Storage denial from a replacement SSR app', async () => {
  const firebaseApp = initializeApp({
    storageBucket: 'demo-vuefire.appspot.com',
  })
  const file = ref(getStorage(firebaseApp), 'profile.png')
  const request = Promise.withResolvers<string>()
  vi.mocked(getDownloadURL).mockReturnValueOnce(request.promise)
  const scope = effectScope()
  let read!: Promise<string | null>
  const start = () => {
    read = scope.run(() => useStorageFileUrl(file).promise.value)!
    throw new Error('module failed')
  }
  try {
    expect(() =>
      createSSRApp({}).use(VueFire, { firebaseApp, modules: [start] })
    ).toThrow('module failed')
    const replacement = createSSRApp({}).use(VueFire, { firebaseApp })
    const state = useSSRInitialState(undefined, firebaseApp, replacement)
    state.s[file.toString()] = 'replacement'
    request.reject({ code: 'storage/unauthorized' })
    await expect(read).resolves.toBeNull()
    expect(state.s[file.toString()]).toBe('replacement')
  } finally {
    scope.stop()
    await deleteApp(firebaseApp)
  }
})
