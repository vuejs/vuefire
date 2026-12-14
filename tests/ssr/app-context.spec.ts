// @vitest-environment node
import { deleteApp, initializeApp } from 'firebase/app'
import { doc, getFirestore } from 'firebase/firestore'
import { expect, it } from 'vitest'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { getInitialValue } from '../../src/ssr/initialState'
import {
  VueFire,
  getCurrentUser,
  useCurrentUser,
  useFirebaseApp,
  usePendingPromises,
  useSSRInitialState,
} from '../../src'
import { VueFireAuthServer } from '../../src/server'
import { addPendingPromise } from '../../src/ssr/plugin'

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
