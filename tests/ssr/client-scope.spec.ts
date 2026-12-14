import { deleteApp, initializeApp } from 'firebase/app'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createApp } from 'vue'
import type { FirebaseApp } from 'firebase/app'
import { VueFire, usePendingPromises, useSSRInitialState } from '../../src'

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

it('uses the latest app outside of components after a remount', async () => {
  mount().unmount()
  const app = mount()
  const state = useSSRInitialState(undefined, firebaseApp)
  expect(state).toBe(useSSRInitialState(undefined, firebaseApp, app))
  await expect(usePendingPromises(firebaseApp)).resolves.toEqual([])
  app.unmount()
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
