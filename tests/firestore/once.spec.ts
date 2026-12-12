import {
  getDoc,
  getDocs,
  type DocumentReference,
  type Query,
} from 'firebase/firestore'
import { flushPromises } from '@vue/test-utils'
import { ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { bindCollection, bindDocument } from '../../src/firestore/bind'
import { ops } from '../../src/firestore/useFirestoreRef'

vi.mock('firebase/firestore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('firebase/firestore')>()),
  getDoc: vi.fn(),
  getDocs: vi.fn(),
}))

const document = {
  type: 'document',
  path: 'users/one',
  converter: {},
} as DocumentReference
const query = {} as Query
const options = { once: true }

describe('stopping one-time Firestore reads', () => {
  it.each(['success', 'failure'])(
    'ignores a late document %s',
    async (result) => {
      const target = ref()
      const resolve = vi.fn()
      const reject = vi.fn()
      const read = vi.mocked(getDoc)
      if (result === 'failure') read.mockRejectedValueOnce(new Error('late'))
      else
        read.mockResolvedValueOnce({
          exists: () => false,
        } as unknown as Awaited<ReturnType<typeof getDoc>>)

      const stop = bindDocument(target, document, ops, resolve, reject, options)
      stop(() => 'reset')
      await flushPromises()
      expect(target.value).toBe('reset')
      expect(resolve).not.toHaveBeenCalled()
      expect(reject).not.toHaveBeenCalled()
    }
  )

  it.each(['success', 'failure'])(
    'ignores a late collection %s',
    async (result) => {
      const target = ref<unknown[]>([])
      const resolve = vi.fn()
      const reject = vi.fn()
      const read = vi.mocked(getDocs)
      if (result === 'failure') read.mockRejectedValueOnce(new Error('late'))
      else
        read.mockResolvedValueOnce({
          docChanges: () => [],
        } as unknown as Awaited<ReturnType<typeof getDocs>>)

      const stop = bindCollection(target, query, ops, resolve, reject, options)
      stop(() => ['reset'])
      await flushPromises()
      expect(target.value).toEqual(['reset'])
      expect(resolve).not.toHaveBeenCalled()
      expect(reject).not.toHaveBeenCalled()
    }
  )

  it('ignores a nested read after resetting the parent', async () => {
    const target = ref()
    const resolve = vi.fn()
    const reject = vi.fn()
    vi.mocked(getDoc)
      .mockResolvedValueOnce({
        exists: () => true,
        data: () => ({ owner: document }),
      } as unknown as Awaited<ReturnType<typeof getDoc>>)
      .mockResolvedValueOnce({ exists: () => false } as unknown as Awaited<
        ReturnType<typeof getDoc>
      >)

    const stop = bindDocument(target, document, ops, resolve, reject, options)
    await Promise.resolve()
    expect(target.value.owner).toBe(document.path)
    stop(true)
    await flushPromises()
    expect(target.value).toBeNull()
    expect(resolve).not.toHaveBeenCalled()
    expect(reject).not.toHaveBeenCalled()
  })
})
