// @vitest-environment node
import { deleteApp, initializeApp } from 'firebase/app'
import { doc, getFirestore } from 'firebase/firestore'
import { expect, it } from 'vitest'
import { createSSRApp } from 'vue'
import {
  VueFire,
  useFirebaseApp,
  usePendingPromises,
  useSSRInitialState,
} from '../../src'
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
