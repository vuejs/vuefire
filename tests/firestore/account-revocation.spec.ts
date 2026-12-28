import { collection, doc, getDoc, onSnapshot } from 'firebase/firestore'
import { createApp, effectScope } from 'vue'
import { expect, it, vi } from 'vitest'
import {
  useCollection,
  useDocument,
  usePendingPromises,
  useSSRInitialState,
  VueFire,
} from '../../src'
import { clearInitialState } from '../../src/ssr/plugin'
import { firebaseApp, firestore } from '../utils'

vi.mock('firebase/firestore', async (load) => ({
  ...(await load<typeof import('firebase/firestore')>()),
  getDoc: vi.fn(),
  onSnapshot: vi.fn(),
}))

const denied = Object.assign(new Error('Denied'), { code: 'permission-denied' })
const snapshot = (label: string) => ({
  metadata: { fromCache: false },
  exists: () => true,
  data: () => ({ label }),
})

function setup() {
  const listeners: Array<{
    next: (snapshot: unknown) => void
    fail: (error: Error) => void
  }> = []
  vi.mocked(onSnapshot).mockImplementation(((
    _source: unknown,
    next: (snapshot: unknown) => void,
    fail: (error: Error) => void
  ) => {
    listeners.push({ next, fail })
    return () => {}
  }) as unknown as typeof onSnapshot)

  const app = createApp({}).use(VueFire, { firebaseApp })
  const scope = effectScope()
  const bind = <T>(read: () => T) => app.runWithContext(() => scope.run(read)!)
  return { listeners, app, scope, bind }
}

it.each(['established', 'unestablished', 'once', 'pending'] as const)(
  'handles a denial from a previous account read (%s)',
  async (mode) => {
    const { listeners, app, scope, bind } = setup()
    const source = doc(firestore, 'profile/' + mode)
    const other = doc(firestore, 'profile/other')
    try {
      let denyPrevious!: (error: Error) => void
      if (mode === 'once') {
        vi.mocked(getDoc).mockReturnValueOnce(
          new Promise((_, reject) => (denyPrevious = reject))
        )
      }
      const previous = bind(() =>
        useDocument(source, { once: mode === 'once' })
      )
      if (mode !== 'once') denyPrevious = listeners[0].fail
      if (mode === 'established' || mode === 'pending') {
        listeners[0].next(snapshot('previous'))
        await previous.promise.value
      }

      clearInitialState(app)
      const current = bind(() => useDocument(source))
      const currentListener = listeners.at(-1)!
      const sibling = bind(() => useDocument(other))
      const pending = usePendingPromises(firebaseApp, app)
      if (mode === 'pending') {
        denyPrevious(denied)
        listeners.at(-1)!.next(snapshot('sibling'))
        await expect(pending).resolves.toEqual([
          [source.path, null],
          [other.path, { label: 'sibling' }],
        ])
        currentListener.next(snapshot('current'))
        await current.promise.value
        expect(
          useSSRInitialState(undefined, firebaseApp, app).f[source.path]
        ).toEqual({ label: 'current' })
        return
      }
      currentListener.next(snapshot('current'))
      await current.promise.value

      const cache = useSSRInitialState(undefined, firebaseApp, app).f
      expect(cache[source.path]).toEqual({ label: 'current' })
      denyPrevious(denied)
      if (mode !== 'established') {
        await expect(previous.promise.value).rejects.toBe(denied)
      }
      expect(previous.value).toBeNull()

      const expected = mode === 'established' ? null : { label: 'current' }
      expect(cache[source.path]).toEqual(expected ?? undefined)
      listeners.at(-1)!.next(snapshot('sibling'))
      await sibling.promise.value
      await expect(pending).resolves.toEqual([
        [source.path, expected],
        [other.path, { label: 'sibling' }],
      ])
    } finally {
      scope.stop()
    }
  }
)

it.each([
  ['document', 'root'],
  ['document', 'nested'],
  ['document', 'nested after load'],
  ['collection', 'root'],
  ['collection', 'nested'],
  ['collection', 'nested after load'],
] as const)(
  'handles a live %s denial across account changes (%s)',
  async (kind, failure) => {
    const { listeners, app, scope, bind } = setup()
    const list = collection(firestore, `linked-${kind}-${failure}`)
    const source = kind === 'document' ? doc(list, 'profile') : list
    const open = () =>
      bind(() =>
        source.type === 'document'
          ? useDocument(source, { waitForRefs: true })
          : useCollection(source)
      )
    const rootSnapshot = (data: object) => {
      const row = { ...snapshot(''), id: 'profile', data: () => data }
      return kind === 'document'
        ? row
        : {
            metadata: row.metadata,
            docChanges: () => [{ type: 'added', newIndex: 0, doc: row }],
          }
    }
    const other = doc(firestore, 'profile/other')
    try {
      const previous = open()
      listeners[0].next(rootSnapshot({ link: doc(list, 'linked') }))
      expect(listeners).toHaveLength(2)
      expect(previous.pending.value).toBe(true)
      if (failure === 'nested after load') {
        listeners[1].next(snapshot('previous'))
        await previous.promise.value
      }

      clearInitialState(app)
      const current = open()
      const readCurrent = listeners.at(-1)!.next
      const sibling = bind(() => useDocument(other))
      const pending = usePendingPromises(firebaseApp, app)
      const data = { label: 'current' }
      const value = kind === 'document' ? data : [data]
      readCurrent(rootSnapshot(data))
      await current.promise.value

      const cache = useSSRInitialState(undefined, firebaseApp, app).f
      expect(cache[source.path]).toEqual(value)
      listeners[failure === 'root' ? 0 : 1].fail(denied)
      if (failure !== 'nested after load')
        await expect(previous.promise.value).rejects.toBe(denied)
      expect(previous.error.value).toBe(denied)
      expect(cache[source.path]).toEqual(failure === 'root' ? undefined : value)

      listeners.at(-1)!.next(snapshot('sibling'))
      await sibling.promise.value
      await expect(pending).resolves.toEqual([
        [source.path, failure === 'root' ? null : value],
        [other.path, { label: 'sibling' }],
      ])
    } finally {
      scope.stop()
    }
  }
)
