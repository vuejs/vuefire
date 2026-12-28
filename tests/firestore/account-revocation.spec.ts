import { doc, getDoc, onSnapshot } from 'firebase/firestore'
import { createApp, effectScope } from 'vue'
import { expect, it, vi } from 'vitest'
import {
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

it.each(['established', 'unestablished', 'once', 'pending'] as const)(
  'handles a denial from a previous account read (%s)',
  async (mode) => {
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
    const source = doc(firestore, 'profile/' + mode)
    const other = doc(firestore, 'profile/other')
    const bind = (source: typeof other, once = false) =>
      app.runWithContext(() => scope.run(() => useDocument(source, { once }))!)
    try {
      let denyPrevious!: (error: Error) => void
      if (mode === 'once') {
        vi.mocked(getDoc).mockReturnValueOnce(
          new Promise((_, reject) => (denyPrevious = reject))
        )
      }
      const previous = bind(source, mode === 'once')
      if (mode !== 'once') denyPrevious = listeners[0].fail
      if (mode === 'established' || mode === 'pending') {
        listeners[0].next(snapshot('previous'))
        await previous.promise.value
      }

      clearInitialState(app)
      const current = bind(source)
      const currentListener = listeners.at(-1)!
      const sibling = bind(other)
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
