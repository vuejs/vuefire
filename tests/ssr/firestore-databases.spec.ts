// @vitest-environment node
import { parse, stringify } from 'devalue'
import { deleteApp, initializeApp } from 'firebase/app'
import { collection, doc, getFirestore, limit, query } from 'firebase/firestore'
import {
  afterAll,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
} from 'vitest'
import { createSSRApp } from 'vue'
import {
  VueFire,
  _VueFireFirestore,
  useFirestore,
  useSSRInitialState,
} from '../../src'
import { getInitialValue, type SSRStore } from '../../src/ssr/initialState'
import { addPendingPromise, usePendingPromises } from '../../src/ssr/plugin'

function mixedPayloads(state: SSRStore) {
  const json = JSON.parse(JSON.stringify(state))
  const devalued = parse(stringify(state))
  const cloned = structuredClone(state)
  // Only JSON supplies an empty cache for older clients.
  expect(json.f).toEqual({})
  expect(devalued).not.toHaveProperty('f')
  expect(cloned).not.toHaveProperty('f')
  return [json, devalued, cloned]
}

describe('Firestore database hydration', () => {
  const app = initializeApp(
    { projectId: 'demo-vuefire' },
    'ssr-firestore-databases'
  )
  const document = doc(getFirestore(app), 'users/one')
  const archive = doc(getFirestore(app, 'archive'), document.path)

  beforeEach(() => {
    useSSRInitialState({ f: {}, r: {}, s: {}, u: {} }, app)
  })
  afterAll(() => deleteApp(app))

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

    for (const payload of mixedPayloads(state)) {
      useSSRInitialState(payload, app)
      expect(getInitialValue(document, 'shared', null, app)).toBe('corrected')
      expect(getInitialValue(document, 'seed', null, app)).toBe('added')
      expect(getInitialValue(document, 'removed', null, app)).toBeNull()
      expect(getInitialValue(archive, 'shared', null, app)).toBe('archive')
    }
  })

  it('applies the Nuxt selection to a store created before installation', async () => {
    const firebaseApp = initializeApp(app.options, 'early')
    onTestFinished(() => deleteApp(firebaseApp))
    const vueApp = createSSRApp({})
    const state = useSSRInitialState(undefined, firebaseApp, vueApp)
    const primary = doc(getFirestore(firebaseApp), document.path)
    addPendingPromise(
      Promise.resolve('default'),
      primary,
      'profile',
      firebaseApp,
      vueApp
    )
    vueApp.use(VueFire, {
      firebaseApp,
      modules: [_VueFireFirestore('archive')],
    })
    const selected = vueApp.runWithContext(() =>
      doc(useFirestore(), document.path)
    )
    addPendingPromise(
      Promise.resolve('private'),
      selected,
      'profile',
      firebaseApp,
      vueApp
    )
    await usePendingPromises(firebaseApp, vueApp)
    expect(useSSRInitialState(undefined, firebaseApp, vueApp)).toBe(state)
    expect(state.f.profile).toBe('private')
    delete state.f.profile
    expect(stringify(state)).not.toContain('private')
    expect(
      getInitialValue(primary, 'profile', null, firebaseApp, vueApp)
    ).toBeNull()
  })

  it('filters the configured Nuxt database before serializing the SSR payload', async () => {
    const firebaseApp = initializeApp(app.options, 'configured')
    onTestFinished(() => deleteApp(firebaseApp))
    const vueApp = createSSRApp({}).use(VueFire, {
      firebaseApp,
      modules: [_VueFireFirestore('archive')],
    })
    const state = useSSRInitialState(undefined, firebaseApp, vueApp)
    const cache = state.f
    const selected = vueApp.runWithContext(() =>
      doc(useFirestore(), document.path)
    )
    const primary = doc(getFirestore(firebaseApp), document.path)
    const other = doc(getFirestore(firebaseApp, 'reports'), document.path)
    for (const [source, value] of [
      [primary, 'private-default'],
      [selected, 'private-archive'],
      [other, 'public-reports'],
    ] as const) {
      addPendingPromise(
        Promise.resolve(value),
        source,
        undefined,
        firebaseApp,
        vueApp
      )
    }
    await usePendingPromises(firebaseApp, vueApp)

    useSSRInitialState(state, firebaseApp, vueApp)
    expect(state.f).toBe(cache)
    expect(state.f[document.path]).toBe('private-archive')
    expect(state.databases?.['(default)'][document.path]).toBe(
      'private-default'
    )
    delete state.f[document.path]
    for (const payload of mixedPayloads(state)) {
      expect(JSON.stringify(payload)).not.toContain('private-archive')
      expect(JSON.stringify(payload)).not.toContain('private-default')
      const restored = useSSRInitialState(payload, firebaseApp, vueApp)
      expect(restored.f).toEqual({})
      restored.f = { [document.path]: 'redacted' }
      expect(
        getInitialValue(selected, undefined, null, firebaseApp, vueApp)
      ).toBe('redacted')
      expect(
        getInitialValue(primary, undefined, null, firebaseApp, vueApp)
      ).toBeNull()
      expect(getInitialValue(other, undefined, null, firebaseApp, vueApp)).toBe(
        'public-reports'
      )
    }
  })

  it('lets a legacy filter enumerate SDK defaults and a scoped filter edit only one database', () => {
    const firebaseApp = initializeApp(app.options, 'legacy-filter')
    onTestFinished(() => deleteApp(firebaseApp))
    const vueApp = createSSRApp({}).use(VueFire, {
      firebaseApp,
      modules: [_VueFireFirestore('archive')],
    })
    const state = useSSRInitialState(undefined, firebaseApp, vueApp)
    const primary = state.databases!['(default)']
    primary.secret = 'private'
    state.f.shared = 'archive'
    primary.shared = 'primary'
    expect({ ...state.f }).toEqual({ secret: 'private', shared: 'archive' })
    expect('secret' in state.f).toBe(true)
    state.f.secret = 'updated'
    expect(primary.secret).toBe('updated')
    const view = state.f
    state.f = view
    for (const key of Object.keys(state.f)) {
      if (key !== 'shared') delete state.f[key]
    }
    expect(stringify(state)).not.toContain('updated')
    expect(primary.shared).toBe('primary')
    delete primary.shared
    expect(state.f.shared).toBe('archive')
  })

  it('keeps a flat allowlist in the original databases and drops shadowed values', () => {
    const firebaseApp = initializeApp(app.options, 'replace-filter')
    onTestFinished(() => deleteApp(firebaseApp))
    const vueApp = createSSRApp({}).use(VueFire, {
      firebaseApp,
      modules: [_VueFireFirestore('archive')],
    })
    const state = useSSRInitialState(undefined, firebaseApp, vueApp)
    const selected = doc(getFirestore(firebaseApp, 'archive'), document.path)
    const primary = state.databases!['(default)']
    state.f.shared = 'archive'
    primary.shared = 'private'
    primary.profile = 'primary'
    state.f.shared = 'redacted'
    expect(primary).not.toHaveProperty('shared')
    primary.shared = 'private'
    state.f = { ...state.f }
    expect(state.databases!['(default)']).toEqual({ profile: 'primary' })
    expect(
      getInitialValue(selected, 'profile', null, firebaseApp, vueApp)
    ).toBeNull()
    expect(getInitialValue(selected, 'shared', null, firebaseApp, vueApp)).toBe(
      'redacted'
    )
    state.f = {}
    for (const payload of mixedPayloads(state)) {
      expect(Object.values(payload.databases)).toEqual([{}, {}])
    }
  })

  it.each([
    ['default', true],
    ['all', true],
    ['default', false],
    ['all', false],
  ] as const)(
    'keeps filtered caches isolated (removed: %s, re-register: %s)',
    (removed, register) => {
      const firebaseApp = initializeApp(app.options, 'filtered')
      onTestFinished(() => deleteApp(firebaseApp))
      const vueApp = createSSRApp({}).use(VueFire, {
        firebaseApp,
        modules: [_VueFireFirestore('archive')],
      })
      const state = useSSRInitialState(undefined, firebaseApp, vueApp)
      state.f.profile = 'private'
      if (removed === 'all') delete state.databases
      else delete state.databases!['(default)']
      if (register) useSSRInitialState(state, firebaseApp, vueApp)
      const primary = doc(getFirestore(firebaseApp), document.path)
      expect(
        getInitialValue(primary, 'profile', null, firebaseApp, vueApp)
      ).toBeNull()
      if (removed === 'all') {
        expect(stringify(state)).not.toContain('private')
        expect(state.f).toEqual({})
      } else {
        expect(state.f.profile).toBe('private')
      }
      state.f.profile = 'updated'
      expect(
        getInitialValue(primary, 'profile', null, firebaseApp, vueApp)
      ).toBeNull()
    }
  )

  it('restores a writable default cache when a filtered payload omits it', async () => {
    const state = useSSRInitialState(
      { f: { seed: 'kept' }, databases: {}, r: {}, s: {}, u: {} },
      app
    )
    addPendingPromise(Promise.resolve('loaded'), document, 'fresh', app)
    await usePendingPromises(app)
    expect(state.f).toEqual({ seed: 'kept', fresh: 'loaded' })
    expect(state.databases?.['(default)']).toBe(state.f)
  })

  it('enumerates the live default cache for redaction before serialization', async () => {
    const state = useSSRInitialState(undefined, app)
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
    for (const payload of mixedPayloads(state)) {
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
    getInitialValue(archive, 'shared', null, app)
    const state = useSSRInitialState(undefined, app)
    const original = state.f
    addPendingPromise(Promise.resolve('old'), document, 'shared', app)
    state.f = { shared: 'replacement' }
    await usePendingPromises(app)
    expect(original.shared).toBe('old')
    expect(state.f.shared).toBe('replacement')
  })

  it('restores the fallback in its original cache after cancellation', async () => {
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
})
