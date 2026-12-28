// @vitest-environment node
import { AsyncLocalStorage } from 'node:async_hooks'
import { deleteApp, type FirebaseApp, initializeApp } from 'firebase/app'
import { inMemoryPersistence, initializeAuth } from 'firebase/auth'
import { doc, getFirestore } from 'firebase/firestore'
import { expect, it } from 'vitest'
import { type App, createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { getInitialValue } from '../../src/ssr/initialState'
import {
  VueFire,
  VueFireAuthOptionsFromAuth,
  getCurrentUser,
  useCurrentUser,
  useDatabase,
  useFirebaseApp,
  useFirebaseStorage,
  useFirestore,
  usePendingPromises,
  useSSRInitialState,
} from '../../src'
import { VueFireAuthServer } from '../../src/server'
import { addPendingPromise } from '../../src/ssr/plugin'
import { _setAppContextResolver } from '../../src/app'

const requests = new AsyncLocalStorage<{
  firebaseApp: FirebaseApp
  vueApp: App
}>()

it('settles the request user when a supplied Auth starts signed out on the server', async () => {
  const firebaseApp = initializeApp(
    { projectId: 'demo-vuefire', apiKey: 'demo' },
    'server-auth'
  )
  try {
    const auth = initializeAuth(firebaseApp, {
      persistence: inMemoryPersistence,
    })
    const app = createSSRApp({}).use(VueFire, {
      firebaseApp,
      modules: [VueFireAuthOptionsFromAuth({ auth })],
    })
    await expect(getCurrentUser(undefined, app)).resolves.toBeNull()
    expect(useCurrentUser(undefined, app).value).toBeNull()
  } finally {
    await deleteApp(firebaseApp)
  }
})

it.each([false, true])(
  'rolls back the framework lookup unless a nested installation succeeded (nested: %s)',
  async (nested) => {
    const firebaseApp = initializeApp({ projectId: 'demo-vuefire' }, 'rollback')
    const previous = { firebaseApp, vueApp: createSSRApp({}) }
    const replacement = { firebaseApp, vueApp: createSSRApp({}) }
    const lookup = () => requests.getStore()
    const next = new AsyncLocalStorage<typeof previous>()
    const resolve = () => next.getStore()
    try {
      previous.vueApp.use(VueFire, { firebaseApp, _getAppContext: lookup })
      expect(() =>
        createSSRApp({}).use(VueFire, {
          firebaseApp,
          _getAppContext: resolve,
          modules: [
            () => {
              if (nested)
                replacement.vueApp.use(VueFire, {
                  firebaseApp,
                  _getAppContext: resolve,
                })
              throw new Error('module failed')
            },
          ],
        })
      ).toThrow('module failed')
      requests.run(previous, () =>
        next.run(replacement, () => {
          const owner = nested ? replacement : previous
          expect(useSSRInitialState(undefined, firebaseApp)).toBe(
            useSSRInitialState(undefined, firebaseApp, owner.vueApp)
          )
        })
      )
    } finally {
      _setAppContextResolver(undefined)
      await deleteApp(firebaseApp)
    }
  }
)

it('resolves services and hydration from the active request after await', async () => {
  const options = {
    projectId: 'demo-vuefire',
    databaseURL: 'https://demo-vuefire.firebaseio.com',
    storageBucket: 'demo-vuefire.appspot.com',
  }
  const shared = initializeApp(options, 'shared-session')
  const other = initializeApp(options, 'other-session')
  const install = (firebaseApp: FirebaseApp) => {
    const vueApp = createSSRApp({}).use(VueFire, {
      firebaseApp,
      _getAppContext: () => requests.getStore(),
    })
    return { firebaseApp, vueApp }
  }
  const first = install(shared)
  const second = install(shared)
  const third = install(other)
  const read = (context: typeof first) =>
    requests.run(context, async () => {
      await Promise.resolve()
      const { firebaseApp, vueApp } = context
      expect(useFirebaseApp()).toBe(firebaseApp)
      expect(useFirestore().app).toBe(firebaseApp)
      expect(useDatabase().app).toBe(firebaseApp)
      expect(useFirebaseStorage().app).toBe(firebaseApp)
      expect(useFirestore(other.name).app).toBe(other)
      expect(third.vueApp.runWithContext(useFirebaseApp)).toBe(other)
      const state = useSSRInitialState(undefined, firebaseApp)
      expect(state).toBe(useSSRInitialState(undefined, firebaseApp, vueApp))
      return state
    })

  try {
    const [a, b] = await Promise.all([read(first), read(second), read(third)])
    expect(a).not.toBe(b)
    expect(() => useFirebaseApp()).toThrow(/no-app/)
    const guest = initializeApp(options)
    try {
      await read(first)
      expect(useFirebaseApp()).toBe(guest)
    } finally {
      await deleteApp(guest)
    }
  } finally {
    _setAppContextResolver(undefined)
    await Promise.all([deleteApp(shared), deleteApp(other)])
  }
})

it('keeps hydration and pending reads with the requested Firebase app after await', async () => {
  const options = { projectId: 'demo-vuefire' }
  const current = initializeApp(options, 'current')
  const other = initializeApp(options, 'other')
  try {
    const app = createSSRApp({}).use(VueFire, {
      firebaseApp: current,
      _getAppContext: () => requests.getStore(),
    })
    const owner = createSSRApp({}).use(VueFire, { firebaseApp: other })
    const state = useSSRInitialState(undefined, current, app)
    const otherState = useSSRInitialState(undefined, other, owner)
    const source = doc(getFirestore(current), 'profiles/current')
    const otherSource = doc(getFirestore(other), 'profiles/other')
    addPendingPromise(Promise.resolve('current'), source, null, current, app)
    addPendingPromise(Promise.resolve('other'), otherSource, null, other, owner)

    await requests.run({ firebaseApp: current, vueApp: app }, async () => {
      await Promise.resolve()
      expect(useSSRInitialState(undefined, other)).toBe(otherState)
      const replacement = useSSRInitialState(
        { f: { profile: 'other' }, r: {}, s: {}, u: {} },
        other
      )
      expect(useSSRInitialState(undefined, other, owner)).toBe(replacement)
      expect(useSSRInitialState(undefined, current, app)).toBe(state)
      await expect(usePendingPromises(other)).resolves.toEqual([
        [otherSource.path, 'other'],
      ])
      await expect(usePendingPromises()).resolves.toEqual([
        [source.path, 'current'],
      ])
      await expect(usePendingPromises(other, owner)).resolves.toEqual([])

      // A second owner makes the choice ambiguous, even inside another request.
      createSSRApp({}).use(VueFire, { firebaseApp: other })
      expect(() => useSSRInitialState(undefined, other)).toThrow(/Vue app/)
      expect(() => usePendingPromises(other)).toThrow(/Vue app/)
      expect(useSSRInitialState(undefined, other, owner)).toBe(replacement)
    })
  } finally {
    _setAppContextResolver(undefined)
    await Promise.all([deleteApp(current), deleteApp(other)])
  }
})

it('isolates hydration and pending reads in app.runWithContext without a component', async () => {
  const firebaseApp = initializeApp({ projectId: 'demo-vuefire' }, 'shared')
  try {
    const source = doc(getFirestore(firebaseApp), 'profiles/current')
    const first = createSSRApp({}).use(VueFire, { firebaseApp })
    const second = createSSRApp({}).use(VueFire, { firebaseApp })
    const state = () => useSSRInitialState(undefined, firebaseApp)

    expect(first.runWithContext(useFirebaseApp)).toBe(firebaseApp)
    const a = first.runWithContext(state)
    const b = second.runWithContext(state)
    expect(a).not.toBe(b)
    expect(a).toBe(useSSRInitialState(undefined, firebaseApp, first))
    first.runWithContext(() =>
      addPendingPromise(Promise.resolve('first'), source)
    )
    expect(() => useSSRInitialState(undefined, firebaseApp)).toThrow(/Vue app/)
    expect(() => usePendingPromises(firebaseApp)).toThrow(/Vue app/)
    await expect(
      second.runWithContext(() => usePendingPromises())
    ).resolves.toEqual([])
    await expect(
      first.runWithContext(() => usePendingPromises())
    ).resolves.toEqual([[source.path, 'first']])
    expect(a.f[source.path]).toBe('first')
    expect(b.f).toEqual({})
  } finally {
    await deleteApp(firebaseApp)
  }
})

it('connects legacy hydration and pending reads to the only installed Vue app', async () => {
  const firebaseApp = initializeApp({ projectId: 'demo-vuefire' }, 'single')
  try {
    const source = doc(getFirestore(firebaseApp), 'profiles/current')
    const app = createSSRApp({
      setup() {
        const value = getInitialValue(source, 'profile', 'missing', firebaseApp)
        addPendingPromise(Promise.resolve('loaded'), source, 'fresh')
        return () => h('p', String(value))
      },
    })
    app.use(VueFire, { firebaseApp })
    const state = useSSRInitialState(
      { f: { profile: 'hydrated' }, r: {}, s: {}, u: {} },
      firebaseApp
    )
    expect(await renderToString(app)).toBe('<p>hydrated</p>')
    await expect(usePendingPromises(firebaseApp)).resolves.toEqual([
      ['fresh', 'loaded'],
    ])
    expect(state.f).toEqual({ profile: 'hydrated', fresh: 'loaded' })
    expect(useSSRInitialState(undefined, firebaseApp, app)).toBe(state)

    const second = createSSRApp({}).use(VueFire, { firebaseApp })
    expect(useSSRInitialState(undefined, firebaseApp, second).f).toEqual({})
    expect(() => useSSRInitialState(undefined, firebaseApp)).toThrow(/Vue app/)
  } finally {
    await deleteApp(firebaseApp)
  }
})

it('throws on SSR auth reads without a Vue app context instead of hanging or returning undefined', async () => {
  const firebaseApp = initializeApp({ projectId: 'demo-vuefire' }, 'ssr-auth')
  const previousEnv = process.env.NODE_ENV
  try {
    const app = createSSRApp({}).use(VueFire, { firebaseApp })
    const user = { uid: 'alice' } as any
    VueFireAuthServer(firebaseApp, app, user)

    expect(app.runWithContext(() => useCurrentUser().value)).toEqual(user)
    await expect(app.runWithContext(() => getCurrentUser())).resolves.toEqual(
      user
    )

    // Without Vue context (for example after an await) in dev and production
    process.env.NODE_ENV = 'production'
    expect(() => getCurrentUser(firebaseApp.name)).toThrow(
      /Cannot infer the Vue app for SSR/
    )
    expect(() => useCurrentUser(firebaseApp.name)).toThrow(
      /Cannot infer the Vue app for SSR/
    )
    expect(() => app.runWithContext(() => getCurrentUser('other-app'))).toThrow(
      /Cannot infer the Vue app for SSR/
    )
    expect(() => app.runWithContext(() => useCurrentUser('other-app'))).toThrow(
      /Cannot infer the Vue app for SSR/
    )

    // Passing the Vue app explicitly still resolves
    expect(useCurrentUser(firebaseApp.name, app).value).toEqual(user)
    await expect(getCurrentUser(firebaseApp.name, app)).resolves.toEqual(user)
  } finally {
    process.env.NODE_ENV = previousEnv
    await deleteApp(firebaseApp)
  }
})
