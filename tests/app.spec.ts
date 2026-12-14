import { deleteApp, initializeApp } from 'firebase/app'
import { expect, it } from 'vitest'
import { createApp } from 'vue'
import {
  VueFire,
  useDatabase,
  useFirebaseApp,
  useFirebaseStorage,
  useFirestore,
} from '../src'

it('prefers an explicit Firebase app name over the injected app', async () => {
  const options = {
    projectId: 'demo-vuefire',
    databaseURL: 'https://demo-vuefire.firebaseio.com',
    storageBucket: 'demo-vuefire.appspot.com',
  }
  const installed = initializeApp(options, 'installed')
  const other = initializeApp(options, 'other')
  const read = () => [
    useFirebaseApp().name,
    useFirebaseApp('other').name,
    useFirestore('other').app.name,
    useDatabase('other').app.name,
    useFirebaseStorage('other').app.name,
  ]
  const expected = ['installed', 'other', 'other', 'other', 'other']

  try {
    let inComponent: string[] = []
    const app = createApp({
      setup() {
        inComponent = read()
        return () => null
      },
    }).use(VueFire, { firebaseApp: installed })
    app.mount(document.createElement('div'))
    expect(inComponent).toEqual(expected)
    expect(app.runWithContext(read)).toEqual(expected)
    expect(() => app.runWithContext(() => useFirebaseApp('missing'))).toThrow(
      /no-app/
    )
    app.unmount()
  } finally {
    await Promise.all([deleteApp(installed), deleteApp(other)])
  }
})
