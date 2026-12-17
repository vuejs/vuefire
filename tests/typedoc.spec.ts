// @vitest-environment node
import { resolve } from 'node:path'
import ts from 'typescript'
import { expect, it } from 'vitest'

it('resolves vuefire/vite from source when TypeDoc builds before Core', () => {
  const config = ts.getParsedCommandLineOfConfigFile(
    resolve('scripts/typedoc.tsconfig.json'),
    {},
    {
      ...ts.sys,
      onUnRecoverableConfigFileDiagnostic: (error) => {
        throw error
      },
    }
  )
  if (!config) throw new Error('Missing TypeDoc configuration')

  // The normal test run has already built dist. Require the source path so
  // generated declarations cannot mask a broken docs-only checkout.
  const { resolvedModule } = ts.resolveModuleName(
    'vuefire/vite',
    resolve('packages/nuxt/src/module.ts'),
    config.options,
    ts.sys
  )
  expect(resolvedModule?.resolvedFileName).toBe(
    resolve('src/vite.ts').replaceAll('\\', '/')
  )
})
