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
      projectId: 'demo-vuefire',
      appId: '1:123:web:demo',
    },
    emulators: { enabled: true, host: '127.0.0.1' },
    auth: { sessionCookie: { endpoint: '/login/' } },
  },
})
