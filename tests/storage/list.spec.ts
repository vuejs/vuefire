import { deleteApp, initializeApp } from 'firebase/app'
import {
  getStorage,
  list,
  ref as storageRef,
  type StorageReference,
} from 'firebase/storage'
import { renderToString } from '@vue/server-renderer'
import {
  createApp,
  createSSRApp,
  effectScope,
  h,
  nextTick,
  shallowRef,
  watch,
} from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  VueFire,
  usePendingPromises,
  useSSRInitialState,
  useStorageList,
  type UseStorageListOptions,
} from '../../src'
import { firebaseApp, storage, tds } from '../utils'

vi.mock('firebase/storage', async (importOriginal) => ({
  ...(await importOriginal<typeof import('firebase/storage')>()),
  list: vi.fn(),
}))

tds(() => {
  const { items, loadMore } = useStorageList(null, { maxResults: 10 })
  const first: StorageReference | undefined = items.value[0]
  loadMore().then((page) => page?.items)
  // @ts-expect-error: a page can be missing
  loadMore().then((page) => page.items)
  // @ts-expect-error: the page size is a number
  useStorageList(null, { maxResults: '10' })
  return first
})

const folder = storageRef(storage, 'photos')
const other = storageRef(storage, 'videos')
const listed = vi.mocked(list) as ReturnType<typeof vi.fn>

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

function setup(
  source: Parameters<typeof useStorageList>[0],
  options?: UseStorageListOptions,
  initial?: Record<string, unknown>
) {
  const app = createApp({}).use(VueFire, { firebaseApp })
  const state = useSSRInitialState(
    initial && { f: {}, r: {}, u: {}, s: initial },
    firebaseApp,
    app
  ).s
  const scope = effectScope()
  scopes.push(scope)
  const bind = (from = source) =>
    app.runWithContext(() => scope.run(() => useStorageList(from, options)))!
  return {
    scope,
    state,
    bind,
    binding: bind(),
    collect: () => usePendingPromises(firebaseApp, app),
  }
}

function page(
  names: string[],
  nextPageToken?: string,
  prefixes: string[] = []
) {
  const toRef = (path: string) => storageRef(storage, path)
  return {
    items: names.map(toRef),
    prefixes: prefixes.map(toRef),
    nextPageToken,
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

const paths = (refs: { value: StorageReference[] }) =>
  refs.value.map((item) => item.fullPath)

describe('useStorageList()', () => {
  it('loads one page at a time', async () => {
    listed
      .mockResolvedValueOnce(page(['photos/a'], 'second', ['photos/2025']))
      .mockResolvedValueOnce(page(['photos/b'], undefined, ['photos/2026']))
    const { binding } = setup(folder, { maxResults: 2 })
    expect(binding.items.value).toEqual([])
    expect(binding.hasMore.value).toBe(false)
    expect(binding.pending.value).toBe(true)

    await binding.promise.value
    expect(paths(binding.items)).toEqual(['photos/a'])
    expect(binding.hasMore.value).toBe(true)
    expect(binding.pending.value).toBe(false)

    const more = binding.loadMore()
    expect(binding.pending.value).toBe(true)
    const added = await more
    expect(added?.items.map((item) => item.fullPath)).toEqual(['photos/b'])
    expect(paths(binding.items)).toEqual(['photos/a', 'photos/b'])
    expect(paths(binding.prefixes)).toEqual(['photos/2025', 'photos/2026'])
    expect(binding.hasMore.value).toBe(false)
    expect(listed).toHaveBeenLastCalledWith(folder, {
      maxResults: 2,
      pageToken: 'second',
    })

    await expect(binding.loadMore()).resolves.toBeNull()
    expect(listed).toHaveBeenCalledTimes(2)
  })

  it('requests the same page only once', async () => {
    const second = deferred<object>()
    listed
      .mockResolvedValueOnce(page(['photos/a'], 'second'))
      .mockReturnValueOnce(second.promise)
    const { binding } = setup(folder)
    await binding.promise.value
    const requests = [binding.loadMore(), binding.loadMore()]
    second.resolve(page(['photos/b']))
    await Promise.all(requests)
    expect(listed).toHaveBeenCalledTimes(2)
    expect(paths(binding.items)).toEqual(['photos/a', 'photos/b'])
  })

  it.each(['promise', 'hasMore'] as const)(
    'clears the previous folder when a %s watcher refreshes an equivalent reference',
    async (field) => {
      listed
        .mockResolvedValueOnce(page(['photos/a'], 'second', ['photos/sub']))
        .mockRejectedValue(offline)
      let path = 'photos'
      const { binding } = setup(() => storageRef(storage, path))
      await binding.promise.value
      const stop = watch(
        () => binding[field].value,
        () => {
          stop()
          void binding.refresh()
        },
        { flush: 'sync' }
      )
      path = 'videos'
      await binding.refresh()
      await binding.promise.value
      expect(binding.error.value).toBe(offline)
      expect(binding.items.value).toEqual([])
      expect(binding.prefixes.value).toEqual([])
      expect(binding.hasMore.value).toBe(false)
    }
  )

  it('shares the page that triggered a synchronous pending watcher', async () => {
    listed
      .mockResolvedValueOnce(page(['photos/a'], 'second'))
      .mockResolvedValueOnce(page(['photos/b'], 'third'))
    const { binding } = setup(folder)
    await binding.promise.value
    let watching: ReturnType<typeof binding.loadMore> | undefined
    const stop = watch(
      binding.pending,
      () => {
        stop()
        watching = binding.loadMore()
      },
      { flush: 'sync' }
    )
    const more = binding.loadMore()
    expect(watching).toBe(more)
    await more
    expect(paths(binding.items)).toEqual(['photos/a', 'photos/b'])
    expect(listed).toHaveBeenCalledTimes(2)
  })

  it('waits for the first page before loading more', async () => {
    listed
      .mockResolvedValueOnce(page(['photos/a'], 'second'))
      .mockResolvedValueOnce(page(['photos/b']))
    const { binding } = setup(folder)
    await binding.loadMore()
    expect(paths(binding.items)).toEqual(['photos/a', 'photos/b'])
  })

  it.each(['pre', 'sync'] as const)(
    'loads every page from a watcher (flush: %s)',
    async (flush) => {
      listed
        .mockResolvedValueOnce(page(['photos/a'], 'second'))
        .mockResolvedValueOnce(page(['photos/b'], 'third'))
        .mockResolvedValueOnce(page(['photos/c']))
      const { binding } = setup(folder)
      watch(
        binding.items,
        () => {
          if (binding.hasMore.value) binding.loadMore()
        },
        { flush }
      )
      const more = binding.loadMore()
      await vi.waitFor(() => expect(listed).toHaveBeenCalledTimes(3))
      await binding.promise.value
      expect(paths(binding.items)).toEqual(['photos/a', 'photos/b', 'photos/c'])
      expect((await more)?.items[0]?.fullPath).toBe('photos/b')
      expect(binding.hasMore.value).toBe(false)
      expect(binding.pending.value).toBe(false)
    }
  )

  it('keeps the refresh started synchronously by a pending watcher', async () => {
    listed
      .mockResolvedValueOnce(page(['photos/a']))
      .mockResolvedValueOnce(page(['photos/old']))
      .mockResolvedValueOnce(page(['photos/new']))
    const { binding, collect } = setup(folder)
    await binding.promise.value
    const stop = watch(
      binding.pending,
      () => {
        stop()
        void binding.refresh()
      },
      { flush: 'sync' }
    )
    await expect(binding.refresh()).resolves.toBeNull()
    await binding.promise.value
    expect(paths(binding.items)).toEqual(['photos/new'])
    await expect(collect()).resolves.toEqual([
      [`l ${folder.toString()}`, { items: ['photos/new'], prefixes: [] }],
    ])
  })

  it('stops publishing a page when a hasMore watcher switches folders', async () => {
    listed
      .mockResolvedValueOnce(page(['photos/a'], 'second', ['photos/2025']))
      .mockReturnValueOnce(new Promise(() => {}))
    let selected = folder
    const { binding } = setup(() => selected)
    const stop = watch(
      binding.hasMore,
      () => {
        stop()
        selected = other
        void binding.refresh()
      },
      { flush: 'sync' }
    )
    await binding.promise.value
    expect(paths(binding.items)).toEqual([])
    expect(paths(binding.prefixes)).toEqual([])
    expect(binding.hasMore.value).toBe(false)
    expect(binding.pending.value).toBe(true)
  })

  it('does not follow an old page token after a failed refresh', async () => {
    listed
      .mockResolvedValueOnce(page(['photos/a'], 'second'))
      .mockRejectedValueOnce(offline)
      .mockResolvedValueOnce(page(['photos/b']))
    const { binding } = setup(folder)
    await binding.promise.value
    void binding.refresh()
    await expect(binding.loadMore()).resolves.toBeNull()
    expect(listed).toHaveBeenCalledTimes(2)
    expect(binding.error.value).toBe(offline)
  })

  it('drops a running page when the list reloads', async () => {
    const second = deferred<object>()
    listed
      .mockResolvedValueOnce(page(['photos/a'], 'second'))
      .mockReturnValueOnce(second.promise)
      .mockResolvedValueOnce(page(['photos/new'], 'new second'))
      .mockResolvedValueOnce(page(['photos/newer']))
    const { binding } = setup(folder)
    await binding.promise.value
    const more = binding.loadMore()
    const reload = binding.refresh()
    expect(paths(binding.items)).toEqual(['photos/a'])
    second.resolve(page(['photos/b']))
    await expect(more).resolves.toBeNull()
    await reload
    expect(paths(binding.items)).toEqual(['photos/new'])
    await binding.loadMore()
    expect(listed.mock.lastCall![1].pageToken).toBe('new second')
    expect(paths(binding.items)).toEqual(['photos/new', 'photos/newer'])
  })

  it('keeps the loaded files when a page fails and can retry it', async () => {
    listed
      .mockResolvedValueOnce(page(['photos/a'], 'second'))
      .mockRejectedValueOnce(offline)
      .mockResolvedValueOnce(page(['photos/b']))
    const { binding } = setup(folder)
    await binding.promise.value
    await expect(binding.loadMore()).resolves.toBeNull()
    expect(binding.error.value).toBe(offline)
    expect(binding.pending.value).toBe(false)
    expect(binding.hasMore.value).toBe(true)
    expect(paths(binding.items)).toEqual(['photos/a'])

    const retry = binding.loadMore()
    expect(binding.error.value).toBeUndefined()
    await retry
    expect(paths(binding.items)).toEqual(['photos/a', 'photos/b'])
  })

  it('clears every page when access is denied', async () => {
    listed
      .mockResolvedValueOnce(page(['photos/a'], 'second', ['photos/2025']))
      .mockRejectedValueOnce(denied)
    const { binding, state } = setup(folder)
    await binding.promise.value
    expect(Object.keys(state)).toHaveLength(1)
    await binding.loadMore()
    expect(binding.error.value).toBe(denied)
    expect(binding.items.value).toEqual([])
    expect(binding.prefixes.value).toEqual([])
    expect(binding.hasMore.value).toBe(false)
    expect(state).toEqual({})
  })

  it('discards newer first pages of sibling lists when a later page is denied', async () => {
    const older = deferred<object>()
    listed
      .mockResolvedValueOnce(page(['photos/a'], 'second'))
      .mockRejectedValueOnce(denied)
      .mockResolvedValueOnce(page(['photos/b'], 'second'))
      .mockReturnValueOnce(older.promise)
      .mockRejectedValueOnce(denied)
    const { binding, bind, state, collect } = setup(folder)
    await binding.promise.value
    const sibling = bind()
    await sibling.promise.value
    await sibling.refresh()
    expect(Object.values(state)).toEqual([
      { items: ['photos/b'], prefixes: [], nextPageToken: 'second' },
    ])

    const slow = bind()
    await binding.loadMore()
    expect(binding.items.value).toEqual([])
    expect(state).toEqual({})
    older.resolve(page(['photos/c']))
    await slow.promise.value
    expect(state).toEqual({})
    await expect(collect()).resolves.toEqual([])
  })

  it('keeps a list loaded after a newer denial when an older page is denied', async () => {
    const second = deferred<object>()
    listed
      .mockResolvedValueOnce(page(['photos/a'], 'second'))
      .mockReturnValueOnce(second.promise)
      .mockRejectedValueOnce(denied)
      .mockResolvedValueOnce(page(['photos/b']))
    const { binding, bind, state, collect } = setup(folder)
    await binding.promise.value
    const more = binding.loadMore()
    const sibling = bind()
    await sibling.promise.value
    await sibling.refresh()

    second.reject(denied)
    await more
    expect(binding.items.value).toEqual([])
    const current = { items: ['photos/b'], prefixes: [] }
    expect(Object.values(state)).toEqual([current])
    await expect(collect()).resolves.toEqual([
      [`l ${folder.toString()}`, current],
    ])
  })

  it('applies a denied page to the app that requested it', async () => {
    listed
      .mockResolvedValueOnce(page(['photos/a'], 'second'))
      .mockResolvedValueOnce(page(['photos/original']))
      .mockResolvedValueOnce(page(['photos/replacement']))
      .mockRejectedValueOnce(denied)
    const original = setup(null)
    const scope = effectScope()
    scopes.push(scope)
    // Created outside a component, so its requests follow the latest app.
    const binding = scope.run(() => useStorageList(folder))!
    await binding.promise.value
    await original.bind(folder).promise.value
    const replacement = setup(folder)
    await replacement.binding.promise.value

    await binding.loadMore()
    expect(binding.items.value).toEqual([])
    expect(replacement.state).toEqual({})
    await expect(replacement.collect()).resolves.toEqual([])
    const kept = { items: ['photos/original'], prefixes: [] }
    expect(Object.values(original.state)).toEqual([kept])
    await expect(original.collect()).resolves.toEqual([
      [`l ${folder.toString()}`, kept],
    ])
  })

  it('never shows the files of the previous folder', async () => {
    const late = deferred<object>()
    const videos = deferred<object>()
    listed
      .mockResolvedValueOnce(page(['photos/a'], 'second'))
      .mockReturnValueOnce(late.promise)
      .mockReturnValueOnce(videos.promise)
    const source = shallowRef<StorageReference | null>(folder)
    const { binding } = setup(source)
    await binding.promise.value
    const more = binding.loadMore()

    source.value = other
    await nextTick()
    expect(binding.items.value).toEqual([])
    expect(binding.hasMore.value).toBe(false)
    expect(binding.pending.value).toBe(true)
    late.resolve(page(['photos/b']))
    await more
    expect(binding.items.value).toEqual([])
    videos.resolve(page(['videos/a']))
    await binding.promise.value
    expect(paths(binding.items)).toEqual(['videos/a'])

    source.value = null
    await nextTick()
    expect(binding.items.value).toEqual([])
    expect(binding.pending.value).toBe(false)
  })

  it('stops with its scope', async () => {
    const first = deferred<object>()
    listed.mockReturnValueOnce(first.promise)
    const { binding, scope } = setup(folder)
    const more = binding.loadMore()
    scope.stop()
    expect(binding.pending.value).toBe(false)
    first.resolve(page(['photos/a'], 'second'))
    await expect(more).resolves.toBeNull()
    expect(binding.items.value).toEqual([])
    expect(listed).toHaveBeenCalledTimes(1)
  })

  it('stays idle when a watcher stops the binding as a page arrives', async () => {
    listed.mockResolvedValueOnce(page(['photos/a'], 'second'))
    const { binding, scope } = setup(folder)
    watch(binding.items, () => scope.stop(), { flush: 'sync' })
    await binding.promise.value
    expect(binding.pending.value).toBe(false)
  })
})

describe('useStorageList() on the server', () => {
  const key = `l2 ${folder.toString()}`

  it('keeps a collector waiting for the replacement first page', async () => {
    listed
      .mockReturnValueOnce(new Promise(() => {}))
      .mockResolvedValueOnce(page(['photos/new']))
    const { binding, collect } = setup(folder, { maxResults: 2 })
    const pending = collect()
    await binding.refresh()
    await expect(pending).resolves.toEqual([
      [key, { items: ['photos/new'], prefixes: [] }],
    ])
  })

  it('isolates lists for different Firebase apps using the same bucket', async () => {
    const app = initializeApp(firebaseApp.options, 'other-list-app')
    try {
      const samePath = storageRef(getStorage(app), folder.fullPath)
      listed
        .mockResolvedValueOnce(page(['photos/a'], 'second'))
        .mockRejectedValueOnce(offline)
        .mockReturnValueOnce(new Promise(() => {}))
      const selected = shallowRef(folder)
      const { binding, state } = setup(selected)
      await binding.promise.value
      const initial = { ...state }
      selected.value = samePath
      await nextTick()
      await binding.promise.value
      expect(paths(binding.items)).toEqual([])
      expect(binding.hasMore.value).toBe(false)
      const client = setup(samePath, undefined, initial)
      expect(paths(client.binding.items)).toEqual([])
    } finally {
      await deleteApp(app)
    }
  })

  it('hydrates the first page and continues after it', async () => {
    listed.mockResolvedValueOnce(
      page(['photos/a?b#c%20'], 'second', ['photos/2025'])
    )
    const server = setup(folder, { maxResults: 2 })
    const collected = await server.collect()
    const state = {
      items: ['photos/a?b#c%20'],
      prefixes: ['photos/2025'],
      nextPageToken: 'second',
    }
    expect(collected).toEqual([[key, state]])
    expect(server.state).toEqual({ [key]: state })

    const reload = deferred<object>()
    listed.mockReturnValueOnce(reload.promise)
    const { binding } = setup(
      folder,
      { maxResults: 2 },
      JSON.parse(JSON.stringify(server.state))
    )
    expect(paths(binding.items)).toEqual(['photos/a?b#c%20'])
    expect(binding.items.value[0]!.toString()).toBe(
      storageRef(storage, 'photos/a?b#c%20').toString()
    )
    expect(paths(binding.prefixes)).toEqual(['photos/2025'])
    expect(binding.hasMore.value).toBe(true)
    expect(binding.pending.value).toBe(false)
    reload.resolve(page(['photos/a?b#c%20', 'photos/new']))
    await binding.promise.value
    expect(binding.items.value).toHaveLength(2)
  })

  it('renders the first page', async () => {
    listed.mockResolvedValueOnce(page(['photos/a', 'photos/b']))
    const app = createSSRApp({
      setup() {
        const { items } = useStorageList(folder)
        return () => h('p', paths(items).join())
      },
    }).use(VueFire, { firebaseApp })
    await expect(renderToString(app)).resolves.toBe('<p>photos/a,photos/b</p>')
  })

  it('keeps empty segments and trailing slashes in names', () => {
    listed.mockReturnValue(new Promise(() => {}))
    const names = ['photos/', 'photos//a', 'photos//']
    const { binding } = setup(folder, undefined, {
      [`l ${folder.toString()}`]: { items: names, prefixes: names },
    })
    expect(paths(binding.items)).toEqual(names)
    expect(paths(binding.prefixes)).toEqual(names)
  })

  it('keeps the first page in the state when setup loads more', async () => {
    listed
      .mockResolvedValueOnce(page(['photos/a'], 'second'))
      .mockResolvedValueOnce(page(['photos/b']))
    const { binding, collect } = setup(folder)
    await binding.loadMore()
    await expect(collect()).resolves.toEqual([
      [
        `l ${folder.toString()}`,
        { items: ['photos/a'], prefixes: [], nextPageToken: 'second' },
      ],
    ])
  })

  it('keeps lists with another page size apart', async () => {
    listed.mockReturnValue(new Promise(() => {}))
    const { binding } = setup(
      folder,
      { maxResults: 3 },
      { [key]: { items: ['photos/a'], prefixes: [] } }
    )
    expect(binding.items.value).toEqual([])
    expect(binding.pending.value).toBe(true)
  })

  it('loads again in the browser after a failed server read', async () => {
    listed.mockRejectedValueOnce(offline)
    const server = setup(folder, { maxResults: 2 })
    await server.collect()
    expect(server.state).toEqual({ [key]: null })

    listed.mockResolvedValueOnce(page(['photos/a']))
    const { binding } = setup(folder, { maxResults: 2 }, { ...server.state })
    expect(binding.pending.value).toBe(true)
    await binding.promise.value
    expect(paths(binding.items)).toEqual(['photos/a'])
  })
})
