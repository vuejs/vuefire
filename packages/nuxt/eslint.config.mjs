// @ts-check
import { createConfigForNuxt } from '@nuxt/eslint-config/flat'

// Run `npx @eslint/config-inspector` to inspect the resolved config interactively
export default createConfigForNuxt({
  features: {
    // Rules for module authors
    tooling: true,
    // Prettier handles formatting across the workspace.
    stylistic: false,
  },
}).append(
  {
    ignores: ['playground/**', '**/typed-router.d.ts'],
  },
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
    },
  }
)
