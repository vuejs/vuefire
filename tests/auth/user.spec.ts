import { deleteApp, initializeApp } from 'firebase/app'
import { inMemoryPersistence } from 'firebase/auth'
import { createApp } from 'vue'
import { expect, it } from 'vitest'
import {
  VueFire,
  VueFireAuthWithDependencies,
  getCurrentUser,
  useCurrentUser,
} from '../../src'

it.each([undefined, 'named'])(
  'resolves navigation guards before and after auth initializes (%s)',
  async (name) => {
    const firebaseApp = initializeApp(
      { apiKey: 'demo-key', projectId: 'demo-vuefire' },
      name
    )
    try {
      const app = createApp({})
      app.use(VueFire, {
        firebaseApp,
        modules: [
          VueFireAuthWithDependencies({
            dependencies: { persistence: inMemoryPersistence },
          }),
        ],
      })

      const guard = getCurrentUser(name)
      const scoped = app.runWithContext(() => getCurrentUser(name))
      await expect(scoped).resolves.toBeNull()
      await expect(guard).resolves.toBeNull()
      expect(useCurrentUser(name)).toBe(useCurrentUser(name, app))
      await expect(getCurrentUser(name)).resolves.toBeNull()
    } finally {
      await deleteApp(firebaseApp)
    }
  }
)
