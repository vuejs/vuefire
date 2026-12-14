// @vitest-environment node
import { resolve } from 'node:path'
import ts from 'typescript'
import { expect, it } from 'vitest'

it('accepts VueFire in the Vue 2.7 app.use signature', () => {
  // Check the public plugin signature against vue-demi's actual 2.7 adapter.
  // The rest of the workspace uses Vue 3.
  const fixture = resolve('tests/fixtures/vue2-plugin.ts')
  const program = ts.createProgram([fixture], {
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    strict: true,
    skipLibCheck: true,
    noEmit: true,
    types: [],
    paths: {
      vue: [fixture],
      'vue-demi': [resolve('node_modules/vue-demi/lib/v2.7/index.d.ts')],
    },
  })
  const diagnostics = program.getSemanticDiagnostics(
    program.getSourceFile(fixture)
  )
  expect(
    diagnostics.map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n'))
  ).toEqual([])
})
