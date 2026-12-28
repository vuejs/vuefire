import { ref as storageRef, uploadString } from 'firebase/storage'
import { createApp, effectScope } from 'vue'
import { afterEach, expect, it } from 'vitest'
import { useStorageList } from '../../src'
import { setupStorageRefs, storage } from '../utils'

const { storageRef: testRef } = setupStorageRefs()
const scopes: Array<{ stop: () => void }> = []
afterEach(() => scopes.splice(0).forEach((scope) => scope.stop()))

function bind<T>(use: () => T) {
  const scope = effectScope()
  scopes.push(scope)
  return createApp({}).runWithContext(() => scope.run(use)!)
}

it('pages through the files and folders of a folder', async () => {
  const folder = testRef('list')
  for (const name of ['a.txt', 'b.txt', 'c.txt', 'nested/d.txt'])
    await uploadString(storageRef(folder, name), name)

  const { items, prefixes, hasMore, loadMore, promise } = bind(() =>
    useStorageList(folder, { maxResults: 2 })
  )
  await promise.value
  expect(hasMore.value).toBe(true)
  while (hasMore.value) expect(await loadMore()).not.toBeNull()
  expect(items.value.map((item) => item.name)).toEqual([
    'a.txt',
    'b.txt',
    'c.txt',
  ])
  expect(prefixes.value.map((prefix) => prefix.name)).toEqual(['nested'])
})

it('reports a denied folder', async () => {
  const { items, error, pending, promise } = bind(() =>
    useStorageList(storageRef(storage, 'private'))
  )
  await expect(promise.value).resolves.toBeNull()
  expect(items.value).toEqual([])
  expect(error.value?.code).toBe('storage/unauthorized')
  expect(pending.value).toBe(false)
})

it.each([0, 1001])('rejects a page size of %i', (maxResults) => {
  expect(() =>
    bind(() => useStorageList(testRef('list'), { maxResults }))
  ).toThrow('options.maxResults')
})
