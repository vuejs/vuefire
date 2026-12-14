import { deleteApp, initializeApp } from 'firebase/app'
import { createApp, h, ref } from 'vue-demi'
import { expect, it, vi } from 'vitest'
import {
  VueFire,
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
