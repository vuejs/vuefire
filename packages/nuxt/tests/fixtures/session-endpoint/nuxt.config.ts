import { fileURLToPath } from 'node:url'

export default defineNuxtConfig({
  modules: [
    fileURLToPath(new URL('../../../dist/module.mjs', import.meta.url)),
  ],
  devtools: { enabled: false },
  compatibilityDate: '2025-01-01',
  vuefire: {
    config: {
      apiKey: 'demo-key',
      authDomain: 'demo-vuefire.firebaseapp.com',
      projectId: 'demo-build-default',
      appId: '1:123:web:demo',
    },
    emulators: { enabled: true, host: '127.0.0.1' },
    admin: { options: { projectId: 'demo-vuefire' } },
    auth: {
      tenantId: 'tenant-a',
      sessionCookie: { endpoint: '/login/', path: '/account' },
    },
  },
})
