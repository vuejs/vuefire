import { describe, expect, it, vi } from 'vitest'
import type { App, ComponentPublicInstance } from 'vue'
import { doc } from 'firebase/firestore'
import { ref as databaseRef } from 'firebase/database'
import {
  VueFire,
  VueFireDatabaseOptionsAPI,
  VueFireFirestoreOptionsAPI,
  databasePlugin,
  firestorePlugin,
  useSSRInitialState,
} from '../src'
import { database, firebaseApp, firestore } from './utils'

vi.mock('vue-demi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue-demi')>()),
  isVue2: true,
  isVue3: false,
}))

describe('Options API on Vue 2.7', () => {
  it('keeps standalone plugins on the Vue constructor with Vue 2 teardown', () => {
    const mixin = vi.fn()
    const prototype = {}
    const Vue = { prototype, mixin } as unknown as App
    databasePlugin(Vue, {})
    firestorePlugin(Vue)
    expect(prototype).toMatchObject({
      $databaseBind: expect.any(Function),
      $firestoreBind: expect.any(Function),
    })
    expect(mixin).toHaveBeenCalledTimes(2)
    for (const [hooks] of mixin.mock.calls) {
      expect(hooks.beforeDestroy).toBeTypeOf('function')
    }
  })

  it('scopes global mixins to their adapter app and releases bindings on destroy', () => {
    // vue-demi shares Vue.mixin across roots but gives each app its own provides.
    const mixins: { created(): void; beforeDestroy(): void }[] = []
    function createRoot(name: string) {
      const provided: Record<symbol, unknown> = {}
      const app = {
        config: {},
        mixin: (mixin: (typeof mixins)[number]) => mixins.push(mixin),
        provide: (key: symbol, value: unknown) => {
          provided[key] = value
        },
        unmount() {},
      } as unknown as App
      VueFire(app, {
        firebaseApp,
        modules: [VueFireDatabaseOptionsAPI({}), VueFireFirestoreOptionsAPI()],
      })
      const state = useSSRInitialState(undefined, firebaseApp, app)
      state.f['items/first'] = { name }
      const source = databaseRef(database, 'items/first')
      state.r[source.toString()] = { name }
      const vm = {
        _provided: provided,
        $data: { document: null, record: null },
        $options: {
          firestore: { document: doc(firestore, 'items/first') },
          firebase: { record: source },
        },
      } as unknown as ComponentPublicInstance
      return { app, vm }
    }

    const first = createRoot('first')
    const second = createRoot('second')
    expect(mixins).toHaveLength(2)
    const unrelated = { _provided: {} }
    for (const mixin of mixins) {
      mixin.created.call(first.vm)
      mixin.created.call(second.vm)
      mixin.created.call(unrelated)
      mixin.beforeDestroy.call(unrelated)
    }
    expect(unrelated).not.toHaveProperty('$databaseBind')
    expect(unrelated).not.toHaveProperty('$firestoreBind')
    for (const [root, name] of [
      [first, 'first'],
      [second, 'second'],
    ] as const) {
      expect(root.vm.$data).toEqual({ document: { name }, record: { name } })
      expect(root.vm.$firebaseRefs.record).toBeDefined()
      expect(root.vm.$rtdbBind).toBe(root.vm.$databaseBind)
      expect(root.vm.$rtdbUnbind).toBe(root.vm.$databaseUnbind)
      expect(root.vm.$firestoreRefs.document).toBeDefined()
      for (const mixin of mixins) mixin.beforeDestroy.call(root.vm)
      expect(root.vm.$firebaseRefs).toBeNull()
      expect(root.vm.$firestoreRefs).toBeNull()
      root.app.unmount()
    }
  })
})
