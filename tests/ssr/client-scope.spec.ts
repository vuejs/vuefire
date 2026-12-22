import { deleteApp, initializeApp } from 'firebase/app'
import { parse, stringify } from 'devalue'
import { doc, getFirestore } from 'firebase/firestore'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createApp } from 'vue'
import type { FirebaseApp } from 'firebase/app'
import { VueFire, usePendingPromises, useSSRInitialState } from '../../src'
import { getInitialValue } from '../../src/ssr/initialState'

let firebaseApp: FirebaseApp
beforeEach(() => {
  firebaseApp = initializeApp({ projectId: 'demo-vuefire' }, 'client')
})
afterEach(async () => {
  vi.unstubAllGlobals()
  await deleteApp(firebaseApp)
})

const mount = () => {
  const app = createApp({ render: () => null }).use(VueFire, { firebaseApp })
  app.mount(document.createElement('div'))
  return app
}

it('keeps the default cache writable after hydrating a multi-database payload', () => {
  const state = useSSRInitialState(
    {
      f: {},
      databases: { '(default)': { shared: 'server' } },
      r: {},
      s: {},
      u: {},
    },
    firebaseApp
  )
  const source = doc(getFirestore(firebaseApp), 'users/a')
  expect(getInitialValue(source, 'shared', null, firebaseApp)).toBe('server')
  state.f.shared = 'updated'
  expect(getInitialValue(source, 'shared', null, firebaseApp)).toBe('updated')
  delete state.f.shared
  expect(getInitialValue(source, 'shared', null, firebaseApp)).toBeNull()
  state.f = { shared: 'replacement' }
  useSSRInitialState(state, firebaseApp)
  expect(getInitialValue(source, 'shared', null, firebaseApp)).toBe(
    'replacement'
  )
})

it('restores a writable cache when devalue omits all Firestore data', () => {
  const payload = parse(stringify({ r: {}, s: {}, u: {} }))
  const state = useSSRInitialState(payload, firebaseApp)
  state.f.profile = 'client'
  const source = doc(getFirestore(firebaseApp), 'users/a')
  expect(getInitialValue(source, 'profile', null, firebaseApp)).toBe('client')
})

it('uses the latest app outside of components after a remount', async () => {
  mount().unmount()
  const app = mount()
  const state = useSSRInitialState(undefined, firebaseApp)
  expect(state).toBe(useSSRInitialState(undefined, firebaseApp, app))
  await expect(usePendingPromises(firebaseApp)).resolves.toEqual([])
  app.unmount()
})

it('keeps a newer app installed by a module that then throws', () => {
  const newer = createApp({ render: () => null })
  const install = () => {
    newer.use(VueFire, { firebaseApp }).mount(document.createElement('div'))
    throw new Error('module failed')
  }
  expect(() =>
    createApp({}).use(VueFire, { firebaseApp, modules: [install] })
  ).toThrow('module failed')
  expect(useSSRInitialState(undefined, firebaseApp)).toBe(
    useSSRInitialState(undefined, firebaseApp, newer)
  )
  newer.unmount()
})

it('does not restore an app unmounted during a failed installation', () => {
  vi.stubGlobal('WeakRef', undefined)
  const previous = mount()
  const state = useSSRInitialState(undefined, firebaseApp)
  const replace = () => {
    previous.unmount()
    throw new Error('module failed')
  }
  expect(() =>
    createApp({}).use(VueFire, { firebaseApp, modules: [replace] })
  ).toThrow('module failed')
  expect(useSSRInitialState(undefined, firebaseApp)).not.toBe(state)
})

it('shares the latest mounted app state without WeakRef and releases it on unmount', () => {
  vi.stubGlobal('WeakRef', undefined)
  const previous = mount()
  const app = mount()
  previous.unmount()
  const state = useSSRInitialState(undefined, firebaseApp)
  expect(state).toBe(useSSRInitialState(undefined, firebaseApp, app))
  app.unmount()
  expect(useSSRInitialState(undefined, firebaseApp)).not.toBe(state)
})
