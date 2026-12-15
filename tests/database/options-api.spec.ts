import { defineComponent, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { ref as databaseRef } from 'firebase/database'
import { VueFire, VueFireDatabaseOptionsAPI, databasePlugin } from '../../src'
import {
  databaseUnbinds,
  internalUnbind,
  unbind,
} from '../../src/database/unbind'
import { database, firebaseApp } from '../utils'

describe('RTDB: Options API unbind', () => {
  it('calls the stored unbind with the reset option and forgets it', () => {
    const stop = vi.fn()
    const unbinds = { items: stop }
    internalUnbind('items', unbinds, true)
    expect(stop).toHaveBeenCalledWith(true)
    expect(unbinds).toEqual({})
    // a second call is a no-op
    internalUnbind('items', unbinds, true)
    expect(stop).toHaveBeenCalledTimes(1)
  })

  it('ignores unknown keys and missing records', () => {
    expect(() => internalUnbind('items', undefined)).not.toThrow()
    expect(() => internalUnbind('items', {})).not.toThrow()
  })

  it('unbinds a target ref', () => {
    const target = ref([])
    const stop = vi.fn()
    databaseUnbinds.set(target, { '': stop })
    unbind(target, false)
    expect(stop).toHaveBeenCalledWith(false)
  })

  it('unbinds an Options API binding and resets the property', () => {
    const { vm } = mount(
      defineComponent({ template: 'no', data: () => ({ items: [] }) }),
      { global: { plugins: [databasePlugin] } }
    )
    // only listens, so no write reaches the emulator
    vm.$databaseBind('items', databaseRef(database, '__tests/unbind'))
    expect(vm.$firebaseRefs).toHaveProperty('items')

    vm.$databaseUnbind('items', () => ['reset'])
    expect(vm.items).toEqual(['reset'])
    expect(vm.$firebaseRefs).not.toHaveProperty('items')

    // unbinding again does nothing
    expect(() => vm.$databaseUnbind('items')).not.toThrow()
    expect(vm.items).toEqual(['reset'])
  })

  it('stops the previous binding when a key is bound again', () => {
    const { vm } = mount(
      defineComponent({ template: 'no', data: () => ({ items: [] }) }),
      { global: { plugins: [databasePlugin] } }
    )
    vm.$databaseBind('items', databaseRef(database, '__tests/unbind'))
    // the reset option of the new binding applies to the previous one
    vm.$databaseBind('items', databaseRef(database, '__tests/unbind'), {
      reset: () => ['first stopped'],
    })
    expect(vm.items).toEqual(['first stopped'])
    vm.$databaseUnbind('items')
  })

  it('installs through the VueFire modules option', () => {
    const { vm } = mount(defineComponent({ template: 'no' }), {
      global: {
        plugins: [
          [VueFire, { firebaseApp, modules: [VueFireDatabaseOptionsAPI()] }],
        ],
      },
    })
    expect(typeof vm.$databaseBind).toBe('function')
    expect(typeof vm.$databaseUnbind).toBe('function')
  })

  it('reads the firebase option when it is a function', () => {
    const source = databaseRef(database, '__tests/unbind')
    const wrapper = mount(
      defineComponent({
        template: 'no',
        data: () => ({ items: [] }),
        firebase() {
          return { items: source }
        },
      }),
      { global: { plugins: [databasePlugin] } }
    )
    expect(wrapper.vm.$firebaseRefs.items.toString()).toBe(source.toString())
    wrapper.unmount()
  })
})
