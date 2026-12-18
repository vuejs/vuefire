import { defineComponent, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { collection } from 'firebase/firestore'
import { VueFire, VueFireFirestoreOptionsAPI, firestorePlugin } from '../../src'
import {
  firestoreUnbinds,
  internalUnbind,
  unbind,
} from '../../src/firestore/unbind'
import { firestore, firebaseApp } from '../utils'

describe('Firestore: Options API unbind', () => {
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
    firestoreUnbinds.set(target, { '': stop })
    unbind(target, false)
    expect(stop).toHaveBeenCalledWith(false)
  })

  it('unbinds an Options API binding and resets the property', () => {
    const { vm } = mount(
      defineComponent({ template: 'no', data: () => ({ items: [] }) }),
      { global: { plugins: [firestorePlugin] } }
    )
    // only listens, so no write reaches the emulator
    vm.$firestoreBind('items', collection(firestore, '__tests_unbind'))
    expect(vm.$firestoreRefs).toHaveProperty('items')

    vm.$firestoreUnbind('items', () => ['reset'])
    expect(vm.items).toEqual(['reset'])
    expect(vm.$firestoreRefs).not.toHaveProperty('items')

    // unbinding again does nothing
    expect(() => vm.$firestoreUnbind('items')).not.toThrow()
    expect(vm.items).toEqual(['reset'])
  })

  it('stops the previous binding when a key is bound again', () => {
    const { vm } = mount(
      defineComponent({ template: 'no', data: () => ({ items: [] }) }),
      { global: { plugins: [firestorePlugin] } }
    )
    vm.$firestoreBind('items', collection(firestore, '__tests_unbind'))
    // the reset option of the new binding applies to the previous one
    vm.$firestoreBind('items', collection(firestore, '__tests_unbind'), {
      reset: () => ['first stopped'],
    })
    expect(vm.items).toEqual(['first stopped'])
    vm.$firestoreUnbind('items')
  })

  it('removes the provisional unbind handle when setup throws', () => {
    const wrapper = mount(
      defineComponent({ template: 'no', data: () => ({ items: [] }) }),
      { global: { plugins: [firestorePlugin] } }
    )
    const { vm } = wrapper
    const failure = new Error('setup failed')
    const run = vi.spyOn(vm.$.appContext.app, 'runWithContext')
    try {
      run.mockImplementationOnce(() => {
        throw failure
      })
      const source = collection(firestore, '__tests_setup_failure')
      expect(() => vm.$firestoreBind('items', source)).toThrow(failure)
      expect(firestoreUnbinds.get(vm)).toEqual({})
      expect(vm.$firestoreRefs).not.toHaveProperty('items')
      vm.$firestoreBind('items', source)
      expect(vm.$firestoreRefs.items).toBe(source)
    } finally {
      run.mockRestore()
      wrapper.unmount()
    }
  })

  it('installs through the VueFire modules option', () => {
    const { vm } = mount(defineComponent({ template: 'no' }), {
      global: {
        plugins: [
          [VueFire, { firebaseApp, modules: [VueFireFirestoreOptionsAPI()] }],
        ],
      },
    })
    expect(typeof vm.$firestoreBind).toBe('function')
    expect(typeof vm.$firestoreUnbind).toBe('function')
  })
})
