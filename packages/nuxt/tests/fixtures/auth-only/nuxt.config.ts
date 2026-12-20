import { fileURLToPath } from 'node:url'

export default defineNuxtConfig({
  modules: [
    fileURLToPath(new URL('../../../dist/module.mjs', import.meta.url)),
  ],
  devtools: { enabled: false },
  compatibilityDate: '2025-01-01',
  vuefire: {
    config: {
      projectId: 'demo-vuefire',
      apiKey: 'demo-key',
      appId: '1:123:web:demo',
    },
    auth: true,
    emulators: false,
    firestorePayload: false,
  },
})
