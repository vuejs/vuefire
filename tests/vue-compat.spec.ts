import { deleteApp, initializeApp } from 'firebase/app'
import { createApp, h, ref } from 'vue-demi'
import { expect, it, vi } from 'vitest'
import {
  VueFire,
  useFirebaseApp,
  useSSRInitialState,
  useDatabaseList,
  useDocument,
  useStorageFileUrl,
} from '../src'

// Vue 2.7 and 3.2 do not provide Vue 3.3's source unwrapping helper.
vi.mock('vue-demi', async (original) => ({
  ...(await original<typeof import('vue-demi')>()),
  toValue: undefined,
  hasInjectionContext: undefined,
}))

it('accepts plain, ref and getter sources without Vue 3.3 helpers', async () => {
  const firebaseApp = initializeApp({ projectId: 'demo-vuefire' }, 'compat')
  const app = createApp({
    setup() {
      const document = useDocument(null)
      const list = useDatabaseList(ref(null))
      const { url } = useStorageFileUrl(() => null)
      return () =>
        h('div', JSON.stringify([document.value, list.value, url.value]))
    },
  })
  const el = document.createElement('div')
  try {
    app.use(VueFire, { firebaseApp })
    app.mount(el)
    expect(el.textContent).toBe('[null,[],null]')
  } finally {
    app.unmount()
    await deleteApp(firebaseApp)
  }
})

it('keeps a named Firebase app and its state on each directly installed root', async () => {
  const roots = ['first', 'second'].map((name) => {
    const firebaseApp = initializeApp({ projectId: 'demo-vuefire' }, name)
    const child = {
      setup() {
        const current = useFirebaseApp()
        const state = useSSRInitialState(undefined, current)
        state.f.owner ??= current.name
        return () => h('div', String(state.f.owner))
      },
    }
    const app = createApp({ render: () => h(child) })
    VueFire(app, { firebaseApp })
    return { app, firebaseApp, el: document.createElement('div') }
  })
  try {
    for (const { app, el } of roots) app.mount(el)
    expect(roots.map(({ el }) => el.textContent)).toEqual(['first', 'second'])
  } finally {
    for (const { app, firebaseApp } of roots) {
      app.unmount()
      await deleteApp(firebaseApp)
    }
  }
})
