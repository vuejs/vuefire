import js from '@eslint/js'
import ts from '@typescript-eslint/eslint-plugin'
import { defineConfig } from 'eslint/config'

export default defineConfig(
  {
    files: ['eslint.config.mjs'],
    extends: [js.configs.recommended],
  },
  {
    files: ['src/**/*.ts', 'tests/**/*.ts'],
    extends: [js.configs.recommended, ts.configs['flat/recommended']],
    rules: {
      // Keep existing generic defaults in the public API.
      '@typescript-eslint/no-explicit-any': 'off',
      // Public interfaces and Vitest augmentations support declaration merging.
      '@typescript-eslint/no-empty-object-type': [
        'error',
        { allowInterfaces: 'with-single-extends' },
      ],
    },
  },
  {
    files: ['tests/**/*.ts'],
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_' },
      ],
    },
  }
)
