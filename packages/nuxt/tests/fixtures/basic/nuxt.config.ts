import { fileURLToPath } from 'node:url'

export default defineNuxtConfig({
  srcDir: '.',
  modules: [
    // Loading the source through Nuxt and Vitest gives V8 two maps for the same file.
    fileURLToPath(new URL('../../../dist/module.mjs', import.meta.url)),
    (_options, nuxt) => {
      const auth = nuxt.options.runtimeConfig.public.vuefire?.emulators?.auth
      if (auth?.host !== '127.0.0.1' || auth.port !== 9099) {
        throw new Error('The basic fixture requires the local Auth emulator')
      }
    },
  ],
  devtools: { enabled: false },
  compatibilityDate: '2025-01-01',
  vuefire: {
    config: {
      apiKey: 'demo-key',
      projectId: 'demo-vuefire',
      storageBucket: 'demo-vuefire.appspot.com',
      databaseURL: 'https://demo-vuefire.firebaseio.com',
      appId: '1:123:web:demo',
    },
    emulators: { enabled: true, host: '127.0.0.1' },
    firestore: { databaseId: 'archive' },
    useRole: true,
    auth: { sessionCookie: true },
  },
})
