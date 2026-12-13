import { defineConfig } from 'vitest/config'

export default defineConfig({
  optimizeDeps: {
    exclude: ['vue-demi'],
  },
  test: {
    coverage: {
      include: ['src/**/*.ts'],
      reporter: ['text', 'json', 'html'],
      exclude: ['src/**/*.spec.ts', 'src/index.ts'],
    },
    projects: [
      {
        extends: true,
        test: {
          name: 'vuefire',
          environment: 'happy-dom',
          include: ['tests/**/*.spec.ts'],
        },
      },
      './packages/nuxt',
    ],
  },
})
