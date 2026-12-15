import { defineComponent, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import {
  databasePlugin,
  DatabasePluginOptions,
  DatabaseSnapshotSerializer,
  FirebaseOption,
} from '../../src'
import { ref as _databaseRef } from 'firebase/database'
import { database, setupDatabaseRefs } from '../utils'

const component = defineComponent({
  template: 'no',
  data: () => ({ itemList: [], item: null }),
})

describe('RTDB: plugin options', () => {
  const { databaseRef, push } = setupDatabaseRefs()

  describe('$databaseBind', () => {
    function factory(pluginOptions?: DatabasePluginOptions) {
      return mount(component, {
        global: {
          plugins: [[databasePlugin, pluginOptions]],
        },
      })
    }

    it('allows customizing $databaseBind', () => {
      const wrapper = factory({
        bindName: '$myBind',
        unbindName: '$myUnbind',
      })
      expect(typeof (wrapper.vm as any).$myBind).toBe('function')
      expect(typeof (wrapper.vm as any).$myUnbind).toBe('function')
    })

    it('returns a promise', async () => {
      const serialize = vi.fn(() => ({ id: '2', foo: 'bar' }))
      const { vm } = factory({ serialize })
      const itemListRef = databaseRef()

      const p = vm.$databaseBind('itemList', itemListRef)
      expect(p).toBeInstanceOf(Promise)
      await expect(p).resolves.toHaveLength(0)
    })

    it('keeps a list an array when reading is denied', async () => {
      const { vm } = factory()
      // database.rules.json denies reads on this path
      const forbidden = _databaseRef(database, 'forbidden')

      await expect(vm.$databaseBind('itemList', forbidden)).rejects.toThrow()
      expect(vm.itemList).toEqual([])

      // binding again must still bind as a list
      const items = databaseRef()
      await push(items, { text: 'foo' })
      await vm.$databaseBind('itemList', items)
      expect(vm.itemList).toEqual([{ text: 'foo' }])
    })

    it('keeps a plugin-level list target an array on a denied read', async () => {
      const target = ref([{ text: 'previous' }])
      const { vm } = factory({ target })
      const forbidden = _databaseRef(database, 'forbidden')

      await expect(vm.$databaseBind('item', forbidden)).rejects.toThrow()
      expect(target.value).toEqual([])
      expect(vm.item).toBeNull()
    })

    it('uses the per-binding target instead of the plugin target on a denied read', async () => {
      const pluginTarget = ref([{ text: 'untouched' }])
      const { vm } = factory({ target: pluginTarget })
      const target = ref({ text: 'previous' })
      const forbidden = _databaseRef(database, 'forbidden')

      await expect(
        vm.$databaseBind('itemList', forbidden, { target })
      ).rejects.toThrow()
      expect(target.value).toBeNull()
      expect(pluginTarget.value).toEqual([{ text: 'untouched' }])
      expect(vm.itemList).toEqual([])
    })

    it('calls custom serialize function with a ref', async () => {
      const serialize = vi.fn(() => ({ id: '2', foo: 'bar' }))
      const { vm } = factory({ serialize })

      const itemListRef = databaseRef()

      const p = vm.$databaseBind('itemList', itemListRef)
      await p
      await push(itemListRef, { text: 'foo' })

      expect(serialize).toHaveBeenCalledTimes(1)
      expect(serialize).toHaveBeenCalledWith(
        expect.objectContaining({ val: expect.any(Function) })
      )
      expect(vm.itemList).toEqual([{ foo: 'bar', id: '2' }])
    })

    it('can override serialize with local option', async () => {
      const serialize = vi.fn(() => ({ id: '2', foo: 'bar' }))
      const items = databaseRef()
      const { vm } = factory({ serialize })

      const spy: DatabaseSnapshotSerializer = vi.fn(() => ({
        id: '3',
        bar: 'bar',
      }))

      vm.$databaseBind('itemList', items, { serialize: spy })
      await push(items, { text: 'foo' })

      expect(serialize).not.toHaveBeenCalled()
      expect(spy).toHaveBeenCalledTimes(1)
      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({ val: expect.any(Function) })
      )
      expect(vm.itemList).toEqual([{ bar: 'bar', id: '3' }])
    })
  })

  describe('firebase option', () => {
    function factory(
      firebase: FirebaseOption,
      pluginOptions?: DatabasePluginOptions
    ) {
      return mount(component, {
        firebase,
        global: {
          plugins: [[databasePlugin, pluginOptions]],
        },
      })
    }

    it('setups $firebaseRefs', async () => {
      const itemSource = databaseRef()
      const itemListSource = databaseRef()
      const { vm } = factory({ item: itemSource, itemList: itemListSource })
      expect(Object.keys(vm.$firebaseRefs).sort()).toEqual(['item', 'itemList'])
      expect(vm.$firebaseRefs.item.key).toBe(itemSource.key)
      expect(vm.$firebaseRefs.itemList.key).toBe(itemListSource.key)
    })

    it('clears $firebaseRefs on unmount', async () => {
      const itemSource = databaseRef()
      const itemListSource = databaseRef()
      const wrapper = factory({ item: itemSource, itemList: itemListSource })
      wrapper.unmount()
      expect(wrapper.vm.$firebaseRefs).toEqual(null)
    })
  })
})
