// @vitest-environment node
import { parse, stringify } from 'devalue'
import { deleteApp, initializeApp } from 'firebase/app'
import { getDatabase, ref as databaseRef } from 'firebase/database'
import { collection, doc, getFirestore, limit, query } from 'firebase/firestore'
import { getStorage, ref as storageRef } from 'firebase/storage'
import {
  afterAll,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
} from 'vitest'
import { useFirestore, useSSRInitialState } from '../../src'
import { getInitialValue } from '../../src/ssr/initialState'
import { addPendingPromise, usePendingPromises } from '../../src/ssr/plugin'

describe('SSR pending promises', () => {
  const app = initializeApp(
    {
      projectId: 'demo-vuefire',
      storageBucket: 'demo-vuefire.appspot.com',
    },
    'pending-promises'
  )
  const document = doc(getFirestore(app), 'users/one')
  const user = databaseRef(getDatabase(app), 'users/one')
  const avatar = storageRef(getStorage(app), 'users/one')
  beforeEach(() => {
    useSSRInitialState({ f: {}, r: {}, s: {}, u: {} }, app)
  })
  afterAll(() => deleteApp(app))

  it('hydrates each Firebase product independently with the same SSR key', async () => {
    const key = 'shared'
    addPendingPromise(Promise.resolve('profile'), document, key, app)
    addPendingPromise(Promise.resolve('status'), user, key, app)
    addPendingPromise(Promise.resolve('avatar'), avatar, key, app)

    const pending = await usePendingPromises(app)
    expect(getInitialValue(document, key, null, app)).toBe('profile')
    expect(getInitialValue(user, key, null, app)).toBe('status')
    expect(getInitialValue(avatar, key, null, app)).toBe('avatar')
    expect(pending).toEqual([
      [key, 'profile'],
      [key, 'status'],
      [key, 'avatar'],
    ])
  })

  it('hydrates matching paths and explicit query keys per Firestore database', async () => {
    const databases = ['(default)', 'archive', 'reports']
    for (const id of databases) {
      const list = collection(getFirestore(app, id), 'users')
      const top = query(list, limit(1))
      addPendingPromise(Promise.resolve(id), doc(list, 'a'), undefined, app)
      addPendingPromise(Promise.resolve([id]), list, undefined, app)
      addPendingPromise(Promise.resolve([id, 1]), top, 'top', app)
    }
    expect(await usePendingPromises(app)).toEqual(
      databases.flatMap((id) => [
        ['users/a', id],
        ['users', [id]],
        ['top', [id, 1]],
      ])
    )

    const state = useSSRInitialState(undefined, app)
    // Older clients look up every Firestore database in f.
    const payload = JSON.parse(JSON.stringify(state))
    expect(payload.f).toEqual({})
    useSSRInitialState(payload, app)
    for (const id of databases) {
      const db = useFirestore({ appName: app.name, databaseId: id })
      const list = collection(db, 'users')
      const top = query(list, limit(1))
      expect(getInitialValue(doc(list, 'a'), undefined, null, app)).toBe(id)
      expect(getInitialValue(list, undefined, null, app)).toEqual([id])
      expect(getInitialValue(top, 'top', null, app)).toEqual([id, 1])
    }
  })

  it('keeps the legacy payload until a named database joins the request', async () => {
    const state = useSSRInitialState(undefined, app)
    addPendingPromise(Promise.resolve('default'), document, undefined, app)
    await usePendingPromises(app)
    expect(state.f).toEqual({ 'users/one': 'default' })
    expect(state.databases).toBeUndefined()

    const archive = doc(getFirestore(app, 'archive'), 'users/one')
    addPendingPromise(Promise.resolve('archive'), archive, undefined, app)
    addPendingPromise(Promise.resolve('later'), document, 'later', app)
    await usePendingPromises(app)

    const payload = JSON.parse(JSON.stringify(state))
    expect(payload.f).toEqual({})
    useSSRInitialState(payload, app)
    expect(getInitialValue(document, undefined, null, app)).toBe('default')
    expect(getInitialValue(archive, undefined, null, app)).toBe('archive')
    expect(getInitialValue(document, 'later', null, app)).toBe('later')
  })

  it('keeps server edits to the default cache out of legacy hydration', async () => {
    const state = useSSRInitialState(undefined, app)
    const cache = state.f
    const archive = doc(getFirestore(app, 'archive'), document.path)
    addPendingPromise(Promise.resolve('original'), document, 'shared', app)
    addPendingPromise(Promise.resolve('private'), document, 'removed', app)
    await usePendingPromises(app)
    addPendingPromise(Promise.resolve('archive'), archive, 'shared', app)
    await usePendingPromises(app)

    expect(state.f.shared).toBe('original')
    state.f.shared = 'corrected'
    state.f.seed = 'added'
    delete state.f.removed
    expect('seed' in state.f).toBe(true)
    expect('removed' in state.f).toBe(false)
    expect(Object.hasOwn(state.f, 'seed')).toBe(true)
    expect(Object.hasOwn(state.f, 'removed')).toBe(false)
    expect(cache).toEqual({ shared: 'corrected', seed: 'added' })
    expect(getInitialValue(document, 'shared', null, app)).toBe('corrected')
    expect(getInitialValue(document, 'removed', null, app)).toBeNull()
    expect(JSON.parse(JSON.stringify(state, ['f', 'shared']))).toEqual({
      f: {},
    })

    for (const payload of [
      JSON.parse(JSON.stringify(state)),
      parse(stringify(state)),
    ]) {
      expect(payload.f ?? {}).toEqual({})
      useSSRInitialState(payload, app)
      expect(getInitialValue(document, 'shared', null, app)).toBe('corrected')
      expect(getInitialValue(document, 'seed', null, app)).toBe('added')
      expect(getInitialValue(document, 'removed', null, app)).toBeNull()
      expect(getInitialValue(archive, 'shared', null, app)).toBe('archive')
    }
  })

  it('enumerates the live default cache for redaction before serialization', async () => {
    const state = useSSRInitialState(undefined, app)
    const archive = doc(getFirestore(app, 'archive'), document.path)
    addPendingPromise(
      Promise.resolve('private-default'),
      document,
      'shared',
      app
    )
    addPendingPromise(Promise.resolve('public-archive'), archive, 'shared', app)
    await usePendingPromises(app)
    state.f.keep = 'public-default'
    expect(Object.entries(state.f)).toEqual([
      ['shared', 'private-default'],
      ['keep', 'public-default'],
    ])
    for (const key of Object.keys(state.f)) {
      if (key !== 'keep') delete state.f[key]
    }
    expect({ ...state.f }).toEqual({ keep: 'public-default' })
    for (const payload of [
      JSON.parse(JSON.stringify(state)),
      parse(stringify(state)),
      structuredClone(state),
    ]) {
      expect(payload.f?.shared).toBeUndefined()
      expect(payload.f?.keep).toBeUndefined()
      expect(JSON.stringify(payload)).not.toContain('private-default')
      useSSRInitialState(payload, app)
      expect(getInitialValue(document, 'shared', null, app)).toBeNull()
      expect(getInitialValue(document, 'keep', null, app)).toBe(
        'public-default'
      )
      expect(getInitialValue(archive, 'shared', null, app)).toBe(
        'public-archive'
      )
    }
  })

  it('keeps a replaced default cache isolated when forwarding a mixed payload', () => {
    const archive = doc(getFirestore(app, 'archive'), document.path)
    getInitialValue(archive, 'shared', null, app)
    const state = useSSRInitialState(undefined, app)
    state.f = { shared: 'replacement' }
    expect(getInitialValue(document, 'shared', null, app)).toBe('replacement')
    const payload = JSON.parse(JSON.stringify(state))
    expect(payload.f).toEqual({})
    const restored = useSSRInitialState(payload, app)
    restored.f.shared = 'updated'
    const forwarded = parse(stringify(restored))
    expect(forwarded).not.toHaveProperty('f')
    expect(forwarded.databases['(default)']).toEqual({ shared: 'updated' })
    restored.f = Object.freeze({ shared: 'sealed' })
    expect(parse(stringify(restored))).not.toHaveProperty('f')
  })

  it('keeps pending writes with their original cache after replacement', async () => {
    const archive = doc(getFirestore(app, 'archive'), document.path)
    getInitialValue(archive, 'shared', null, app)
    const state = useSSRInitialState(undefined, app)
    addPendingPromise(Promise.resolve('old'), document, 'shared', app)
    state.f = { shared: 'replacement' }
    await usePendingPromises(app)
    expect(state.f.shared).toBe('replacement')
  })

  it('restores the fallback in its original cache after cancellation', async () => {
    const archive = doc(getFirestore(app, 'archive'), document.path)
    const state = useSSRInitialState(undefined, app)
    const original = state.f
    getInitialValue(archive, 'shared', null, app)
    addPendingPromise(Promise.resolve('first'), document, 'shared', app)
    state.f = { shared: 'replacement' }
    const stop = addPendingPromise(
      new Promise(() => {}),
      document,
      'shared',
      app
    )
    await Promise.resolve()
    stop()

    expect(await usePendingPromises(app)).toEqual([['shared', 'first']])
    expect(original.shared).toBe('first')
    expect(getInitialValue(document, 'shared', null, app)).toBe('replacement')
  })

  it('preserves the default cache view when registering the same state again', () => {
    const archive = doc(getFirestore(app, 'archive'), document.path)
    getInitialValue(archive, 'shared', null, app)
    const state = useSSRInitialState(undefined, app)
    const cache = state.f
    useSSRInitialState(state, app)
    expect(state.f).toBe(cache)
    state.f = cache
    state.f.shared = 'updated'
    expect(getInitialValue(document, 'shared', null, app)).toBe('updated')
  })

  it('does not hydrate a named reference from a legacy payload', () => {
    useSSRInitialState({ f: { shared: 'legacy' }, r: {}, s: {}, u: {} }, app)
    const archive = doc(getFirestore(app, 'archive'), 'users/one')
    expect(getInitialValue(archive, 'shared', null, app)).toBeNull()
    expect(getInitialValue(document, 'shared', null, app)).toBe('legacy')
  })

  it('isolates named reads by app while allowing a different client app name', async () => {
    const other = initializeApp(app.options, 'shop')
    const client = initializeApp(app.options, 'browser')
    onTestFinished(() => deleteApp(other))
    onTestFinished(() => deleteApp(client))
    const serverDoc = doc(getFirestore(app, 'archive'), 'users/a')
    const otherDoc = doc(getFirestore(other, 'archive'), 'users/a')
    const clientDoc = doc(getFirestore(client, 'archive'), 'users/a')
    addPendingPromise(Promise.resolve('owner'), serverDoc, undefined, app)
    addPendingPromise(Promise.resolve('shop'), otherDoc, undefined, app)
    expect(await usePendingPromises(app)).toEqual([
      ['users/a', 'owner'],
      ['users/a', 'shop'],
    ])

    const state = useSSRInitialState(undefined, app)
    useSSRInitialState(JSON.parse(JSON.stringify(state)), client)
    expect(getInitialValue(clientDoc, undefined, null, client)).toBe('owner')
    expect(getInitialValue(otherDoc, undefined, null, client)).toBe('shop')
  })

  it('restores an already resolved read when the newer read is cancelled', async () => {
    const key = 'restored'
    addPendingPromise(Promise.resolve('first'), document, key, app)
    const later = Promise.resolve().then(() => null)
    const stop = addPendingPromise(later, document, key, app)
    await Promise.resolve()
    stop()
    await expect(usePendingPromises(app)).resolves.toEqual([[key, 'first']])
    expect(getInitialValue(document, key, null, app)).toBe('first')
  })

  it('removes pending fallbacks on denial even if a later read stops', async () => {
    const key = 'denied'
    let finish!: (value: string) => void
    const earlier = new Promise<string>((resolve) => {
      finish = resolve
    })
    addPendingPromise(earlier, document, key, app)
    const deny = addPendingPromise(Promise.resolve(null), document, key, app)
    const stopNewer = addPendingPromise(
      Promise.resolve('newer'),
      document,
      key,
      app
    )
    deny('denied')
    stopNewer()
    finish('previous')
    await earlier
    expect(getInitialValue(document, key, null, app)).toBeNull()
    await expect(usePendingPromises(app)).resolves.toEqual([])
  })

  it('drops finished fallbacks when an already replaced read is denied', async () => {
    const key = 'replaced'
    const deny = addPendingPromise(new Promise(() => {}), document, key, app)
    addPendingPromise(Promise.resolve('secret'), document, key, app)
    await new Promise((resolve) => setTimeout(resolve))
    expect(getInitialValue(document, key, null, app)).toBe('secret')
    deny('denied')
    const stopNewer = addPendingPromise(
      new Promise(() => {}),
      document,
      key,
      app
    )
    stopNewer()
    await expect(usePendingPromises(app)).resolves.toEqual([])
  })

  it('keeps a newer read list when a read of an emptied list is denied', async () => {
    const key = 'orphaned'
    const denyFirst = addPendingPromise(
      new Promise(() => {}),
      document,
      key,
      app
    )
    const denySecond = addPendingPromise(
      new Promise(() => {}),
      document,
      key,
      app
    )
    denySecond('denied')
    addPendingPromise(Promise.resolve('current'), document, key, app)
    denyFirst('denied')
    await expect(usePendingPromises(app)).resolves.toEqual([[key, 'current']])
  })

  it('drops results finished after a read that is later denied', async () => {
    const key = 'finished'
    const deny = addPendingPromise(new Promise(() => {}), document, key, app)
    addPendingPromise(Promise.resolve('stale'), document, key, app)
    const stopNewest = addPendingPromise(
      new Promise(() => {}),
      document,
      key,
      app
    )
    await new Promise((resolve) => setTimeout(resolve))
    deny('denied')
    stopNewest()
    await expect(usePendingPromises(app)).resolves.toEqual([])
    expect(getInitialValue(document, key, null, app)).toBeNull()
  })

  it('does not publish an older in-flight read from a consumed collector after a later denial', async () => {
    const key = 'consumed-denial'
    const first = Promise.withResolvers<string>()
    addPendingPromise(first.promise, document, key, app)
    const waiting = usePendingPromises(app)

    const denyLater = addPendingPromise(
      new Promise(() => {}),
      document,
      key,
      app
    )
    denyLater('denied')

    first.resolve('stale-secret')
    await expect(waiting).resolves.toEqual([[key, null]])
    expect(getInitialValue(document, key, null, app)).toBeNull()
  })

  it('checks for access loss while waiting for another key in the same collection', async () => {
    const slow = Promise.withResolvers<string>()
    const key = 'revoked-before-render'
    addPendingPromise(Promise.resolve('previous'), avatar, key, app)
    addPendingPromise(slow.promise, avatar, 'slow', app)
    const waiting = usePendingPromises(app)
    await new Promise((resolve) => setTimeout(resolve))

    const deny = addPendingPromise(new Promise(() => {}), avatar, key, app)
    deny('denied')
    slow.resolve('allowed')
    await expect(waiting).resolves.toEqual([
      [key, null],
      ['slow', 'allowed'],
    ])
  })

  it('keeps newer registrations when an earlier read is denied', async () => {
    const key = 'allowed'
    const deny = addPendingPromise(Promise.resolve(null), document, key, app)
    addPendingPromise(Promise.resolve('newer'), document, key, app)
    deny('denied')
    await expect(usePendingPromises(app)).resolves.toEqual([[key, 'newer']])
    expect(getInitialValue(document, key, null, app)).toBe('newer')
  })

  it('does not replace a successful newer read when its binding stops', async () => {
    const key = 'latest'
    const stopFirst = addPendingPromise(
      Promise.resolve('first'),
      document,
      key,
      app
    )
    const stopLast = addPendingPromise(
      Promise.resolve('last'),
      document,
      key,
      app
    )
    await expect(usePendingPromises(app)).resolves.toEqual([[key, 'last']])
    stopLast()
    stopFirst()
    expect(getInitialValue(document, key, null, app)).toBe('last')
  })

  it('only unregisters the stopped product for a shared key', async () => {
    const key = 'another'
    addPendingPromise(Promise.resolve('profile'), document, key, app)
    const stop = addPendingPromise(Promise.resolve('status'), user, key, app)
    stop()

    await expect(usePendingPromises(app)).resolves.toEqual([[key, 'profile']])
    expect(getInitialValue(document, key, null, app)).toBe('profile')
    expect(getInitialValue(user, key, null, app)).toBeNull()
  })
})
