import { mount } from '@vue/test-utils'
import { doc } from 'firebase/firestore'
import { ref as databaseRef } from 'firebase/database'
import { describe, expect, it } from 'vitest'
import { type App, defineComponent } from 'vue'
import {
  VueFire,
  VueFireDatabaseOptionsAPI,
  VueFireFirestoreOptionsAPI,
  databasePlugin,
  firestorePlugin,
  useSSRInitialState,
} from '../src'
import { database, firebaseApp, firestore } from './utils'

it('hydrates standalone plugins from the Firebase app state', () => {
  const document = doc(firestore, 'items/standalone')
  const record = databaseRef(database, 'items/standalone')
  const state = useSSRInitialState(undefined, firebaseApp)
  state.f[document.path] = { name: 'document' }
  state.r[record.toString()] = { name: 'record' }
  const wrapper = mount(
    defineComponent({
      render: () => null,
      data: () => ({ document: null, record: null }),
      firestore: { document },
      firebase: { record },
    }),
    { global: { plugins: [firestorePlugin, databasePlugin] } }
  )
  try {
    expect(wrapper.vm.document).toEqual({ name: 'document' })
    expect(wrapper.vm.record).toEqual({ name: 'record' })
  } finally {
    wrapper.unmount()
  }
})

describe('Options API on Vue 3.2', () => {
  it('binds outside setup with the state of the installing app', () => {
    function install(app: App) {
      Reflect.deleteProperty(app, 'runWithContext')
      VueFire(app, {
        firebaseApp,
        modules: [VueFireDatabaseOptionsAPI(), VueFireFirestoreOptionsAPI()],
      })
      const state = useSSRInitialState(undefined, firebaseApp, app)
      state.f.item = { name: 'document' }
      state.r.item = { name: 'record' }
    }
    const wrapper = mount(
      defineComponent({
        render: () => null,
        data: () => ({ document: null, record: null }),
      }),
      { global: { plugins: [install] } }
    )
    // A second installation owns any fallback based on Firebase alone.
    const other = mount(
      { render: () => null },
      {
        global: { plugins: [[VueFire, { firebaseApp }]] },
      }
    )

    try {
      const { vm } = wrapper
      vm.$firestoreBind('document', doc(firestore, 'items/first'), {
        ssrKey: 'item',
      })
      vm.$databaseBind('record', databaseRef(database, 'items/first'), {
        ssrKey: 'item',
      })
      expect(vm.document).toEqual({ name: 'document' })
      expect(vm.record).toEqual({ name: 'record' })
      vm.$firestoreUnbind('document', true)
      vm.$databaseUnbind('record', true)
      expect(vm.document).toBeNull()
      expect(vm.record).toBeNull()
    } finally {
      other.unmount()
      wrapper.unmount()
    }
  })
})
