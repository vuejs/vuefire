import type { FirebaseApp } from 'firebase/app'
import { createApp } from 'vue-demi'
import { VueFire } from '../../src'

// Only the Vue 2 constructor surface used by vue-demi's createApp().use().
export default class Vue {
  static use<T>(
    _plugin: (vue: typeof Vue, options?: T) => void,
    _options?: T
  ): typeof Vue {
    return Vue
  }
}

export type VueConstructor = typeof Vue
declare const firebaseApp: FirebaseApp
createApp({}).use(VueFire, { firebaseApp })
