import { deleteApp, initializeApp } from 'firebase/app'
import { expect, it } from 'vitest'
import { createSSRApp } from 'vue'
import { getFirestore } from 'firebase/firestore'
import {
  VueFire,
  useFirebaseApp,
  useFirestore,
  _VueFireFirestore,
} from 'vuefire'
import { installAppContext } from '../src/runtime/app/context.server'

it('preserves the database after an await across requests sharing a Firebase app', async () => {
  const firebaseApp = initializeApp({ projectId: 'demo-vuefire' }, 'shared')
  function request(databaseId?: string) {
    const nuxtApp = {
      vueApp: createSSRApp({}),
      runWithContext: <T>(fn: () => T) => fn(),
    }
    nuxtApp.vueApp.use(VueFire, {
      firebaseApp,
      _getAppContext: installAppContext(nuxtApp, firebaseApp),
      modules: databaseId ? [_VueFireFirestore(databaseId)] : [],
    })
    return nuxtApp.runWithContext(async () => {
      await Promise.resolve()
      return useFirestore()
    })
  }
  try {
    expect(
      await Promise.all([request('archive'), request('reports'), request()])
    ).toEqual([
      getFirestore(firebaseApp, 'archive'),
      getFirestore(firebaseApp, 'reports'),
      getFirestore(firebaseApp),
    ])
  } finally {
    await deleteApp(firebaseApp)
  }
})

it.each(['return', 'throw'])(
  'clears the app after a synchronous %s, including for detached work',
  async (outcome) => {
    const session = initializeApp({ projectId: 'demo-vuefire' }, 'sync')
    const nuxtApp = {
      vueApp: createSSRApp({}),
      runWithContext: <T>(fn: () => T) => fn(),
    }
    const resolve = installAppContext(nuxtApp, session)!
    const error = new Error('plugin failed')
    let later: Promise<ReturnType<typeof resolve>> | undefined
    const run = () =>
      nuxtApp.runWithContext(() => {
        expect(resolve()?.firebaseApp).toBe(session)
        later = Promise.resolve().then(resolve)
        if (outcome === 'throw') throw error
        return session
      })
    try {
      if (outcome === 'throw') expect(run).toThrow(error)
      else expect(run()).toBe(session)
      expect(resolve()).toBeUndefined()
      await expect(later).resolves.toBeUndefined()
    } finally {
      await deleteApp(session)
    }
  }
)

it('does not expose an in-flight or completed session to unrelated work', async () => {
  const guest = initializeApp({ projectId: 'demo-vuefire' })
  const session = initializeApp(guest.options, 'session')
  const nuxtApp = {
    vueApp: createSSRApp({}),
    runWithContext: <T>(fn: () => T) => fn(),
  }
  const resolve = installAppContext(nuxtApp, session)
  nuxtApp.vueApp.use(VueFire, { firebaseApp: session, _getAppContext: resolve })
  const started = Promise.withResolvers<undefined>()
  const finish = Promise.withResolvers<undefined>()
  const detached = Promise.withResolvers<undefined>()
  try {
    const request = nuxtApp.runWithContext(async () => {
      await Promise.resolve()
      started.resolve(undefined)
      const later = detached.promise.then(() => useFirebaseApp())
      await finish.promise
      return { current: useFirebaseApp(), later }
    })
    await started.promise
    expect(useFirebaseApp()).toBe(guest)
    finish.resolve(undefined)
    const { current, later } = await request
    expect(current).toBe(session)
    detached.resolve(undefined)
    await expect(later).resolves.toBe(guest)
    expect(useFirebaseApp()).toBe(guest)
  } finally {
    await Promise.all([deleteApp(session), deleteApp(guest)])
  }
})
