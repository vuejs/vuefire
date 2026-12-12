import MyModule from '../../../src/module'

export default defineNuxtConfig({
  modules: [MyModule],
  devtools: { enabled: false },
  compatibilityDate: '2025-01-01',
  vuefire: {
    config: {
      apiKey: 'demo-key',
      projectId: 'demo-vuefire',
      appId: '1:123:web:demo',
    },
    emulators: false,
    useRole: true,
    auth: { sessionCookie: true },
  },
})
