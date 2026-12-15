import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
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

  describe('vue-demi adapter roots', () => {
    // vue-demi shares Vue.mixin across roots but gives each app its own provides.
    const mixins: {
      beforeCreate(): void
      created(): void
      beforeDestroy(): void
    }[] = []
    function merge(
      parent: (() => object) | undefined,
      child: object,
      _vm: object,
      _key: string
    ) {
      return parent ? () => ({ ...parent(), ...child }) : child
    }
    const config = { optionMergeStrategies: { provide: merge } }

    function createRoot(name: string) {
      const provided: Record<symbol, unknown> = {}
      const app = {
        config,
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
      return { app, vm, provided, name }
    }

    let first: ReturnType<typeof createRoot>
    let second: ReturnType<typeof createRoot>
    beforeAll(() => {
      first = createRoot('first')
      second = createRoot('second')
    })
    afterAll(() => {
      first.app.unmount()
      second.app.unmount()
    })

    it('scopes global mixins to their adapter app and releases bindings on destroy', () => {
      expect(mixins).toHaveLength(2)
      const unrelated = { _provided: {}, $options: {} }
      const other = { theme: 'dark' }
      expect(
        config.optionMergeStrategies.provide(
          undefined,
          other,
          unrelated,
          'provide'
        )
      ).toBe(other)
      for (const mixin of mixins) {
        mixin.beforeCreate.call(first.vm)
        mixin.beforeCreate.call(second.vm)
        mixin.beforeCreate.call(unrelated)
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
      }
    })

    it('still binds declarative sources if another plugin replaces the merge strategy', () => {
      const vm = {
        _provided: {},
        $options: first.vm.$options,
        $data: { document: null, record: null },
      } as unknown as ComponentPublicInstance & { _provided: object }
      const merged = merge(undefined, first.provided, vm, 'provide')
      for (const mixin of mixins) mixin.beforeCreate.call(vm)
      vm._provided = merged
      for (const mixin of mixins) mixin.created.call(vm)
      expect(vm.$data).toEqual({
        document: { name: 'first' },
        record: { name: 'first' },
      })
      for (const mixin of mixins) mixin.beforeDestroy.call(vm)
    })

    it.each(['root', 'merged root', 'child'])(
      'keeps immediate watcher bindings on a %s',
      (kind) => {
        const { provided, name } = kind === 'child' ? second : first
        const vm = {
          _provided: kind === 'child' ? provided : {},
          $options: {},
          $data: { document: null, record: null },
        } as unknown as ComponentPublicInstance & { _provided: object }
        const parent = kind === 'merged root' ? vi.fn(() => ({})) : undefined
        const merged =
          kind === 'child'
            ? provided
            : config.optionMergeStrategies.provide(
                parent,
                provided,
                vm,
                'provide'
              )
        for (const mixin of mixins) mixin.beforeCreate.call(vm)
        if (parent) expect(parent).not.toHaveBeenCalled()

        // Vue runs immediate watchers before resolving the root's provides.
        const document = doc(firestore, 'items/first')
        const record = databaseRef(database, 'items/first')
        vm.$firestoreBind('document', document)
        vm.$databaseBind('record', record)
        vm._provided = typeof merged === 'function' ? merged() : merged
        if (parent) expect(parent).toHaveBeenCalledTimes(1)
        for (const mixin of mixins) mixin.created.call(vm)
        expect(vm.$data).toEqual({ document: { name }, record: { name } })
        expect(vm.$firestoreRefs.document).toBe(document)
        expect(vm.$firebaseRefs.record).toBeDefined()
        for (const mixin of mixins) mixin.beforeDestroy.call(vm)
      }
    )
  })
})
