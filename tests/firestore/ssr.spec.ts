/**
 * @vitest-environment node
 */
import { beforeEach, describe, it, expect } from 'vitest'
import { setupFirestoreRefs, firebaseApp } from '../utils'
import { ShallowUnwrapRef } from 'vue'
import {
  useDocument,
  VueFire,
  useSSRInitialState,
  useCurrentUser,
} from '../../src'
import { VueFireAuthServer, _stopGlobalScope } from '../../src/server'
import { getGlobalScope } from '../../src/globals'
import type { User } from 'firebase/auth'
import { createSSRApp } from 'vue'
import { renderToString, ssrInterpolate } from '@vue/server-renderer'
import { clearPendingPromises } from '../../src/ssr/plugin'
import { _initialStatesMap } from '../../src/ssr/initialState'

describe('Firestore SSR', async () => {
  const { collection, query, addDoc, setDoc, updateDoc, deleteDoc, doc } =
    setupFirestoreRefs()

  beforeEach(() => {
    clearPendingPromises(firebaseApp)
    // delete any ssr state
    _initialStatesMap.delete(firebaseApp)
  })

  function createMyApp<T>(
    setup: () => T,
    render: (ctx: ShallowUnwrapRef<Awaited<T>>) => unknown
  ) {
    const App = {
      ssrRender(ctx: any, push: any, _parent: any) {
        push(`<p>${ssrInterpolate(render(ctx))}</p>`)
      },
      setup,
    }

    const app = createSSRApp(App)

    return { app }
  }

  it('can await within setup', async () => {
    const docRef = doc<{ name: string }>()
    await setDoc(docRef, { name: 'a' })
    const { app } = createMyApp(
      async () => {
        const { data, promise } = useDocument(docRef)
        await promise.value
        return { data }
      },
      ({ data }) => data?.name
    )

    expect(await renderToString(app)).toBe(`<p>a</p>`)
  })

  it('works without await', async () => {
    const docRef = doc<{ name: string }>()
    await setDoc(docRef, { name: 'hello' })
    const { app } = createMyApp(
      () => {
        const data = useDocument(docRef)
        return { data }
      },
      ({ data }) => data?.name
    )

    expect(await renderToString(app)).toBe(`<p>hello</p>`)
  })

  it('isolates SSR state, auth, and scopes across Vue apps sharing one FirebaseApp', async () => {
    const docA = doc<{ secret: string }>()
    const docB = doc<{ secret: string }>()
    await setDoc(docA, { secret: 'visitor-a-secret' })
    await setDoc(docB, { secret: 'visitor-b-secret' })

    const { app: appA } = createMyApp(
      () => {
        const data = useDocument(docA)
        const user = useCurrentUser()
        return { data, user }
      },
      ({ data, user }) => `${data?.secret}|${user?.uid ?? 'anon'}`
    )
    const { app: appB } = createMyApp(
      () => {
        const data = useDocument(docB)
        const user = useCurrentUser()
        return { data, user }
      },
      ({ data, user }) => `${data?.secret}|${user?.uid ?? 'anon'}`
    )

    appA.use(VueFire, { firebaseApp })
    appB.use(VueFire, { firebaseApp })
    const storeA = useSSRInitialState(undefined, firebaseApp, appA)
    const storeB = useSSRInitialState(undefined, firebaseApp, appB)
    expect(storeA).not.toBe(storeB)

    VueFireAuthServer(firebaseApp, appA, { uid: 'user-a' } as User)
    VueFireAuthServer(firebaseApp, appB, null)

    const scopeA = getGlobalScope(firebaseApp, appA)
    const scopeB = getGlobalScope(firebaseApp, appB)
    expect(scopeA).not.toBe(scopeB)

    const [htmlA, htmlB] = await Promise.all([
      renderToString(appA),
      renderToString(appB),
    ])

    expect(htmlA).toBe('<p>visitor-a-secret|user-a</p>')
    expect(htmlB).toBe('<p>visitor-b-secret|anon</p>')
    expect(storeA.f[docA.path]).toEqual({ secret: 'visitor-a-secret' })
    expect(storeA.f[docB.path]).toBeUndefined()
    expect(storeB.f[docB.path]).toEqual({ secret: 'visitor-b-secret' })
    expect(storeB.f[docA.path]).toBeUndefined()

    _stopGlobalScope(appA)
    expect(scopeA.active).toBe(false)
    expect(scopeB.active).toBe(true)
    _stopGlobalScope(appB)
    expect(scopeB.active).toBe(false)
  })
})
