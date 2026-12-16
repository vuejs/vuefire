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
    // Inherit VueFire's defaults so Nuxt's generated runtime config keeps its inferred types.
    files: ['src/module.ts'],
    rules: {
      '@typescript-eslint/no-empty-object-type': [
        'error',
        { allowInterfaces: 'with-single-extends' },
      ],
    },
  },
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
    },
  }
)
