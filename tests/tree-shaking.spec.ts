// @vitest-environment node
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { expect, it } from 'vitest'

it('keeps Vue reactivity without bundling the DOM renderer for Firestore', async () => {
  // The Firebase product checks externalize Vue. Bundle it here to catch
  // namespace access that keeps every Vue export alive.
  const { metafile } = await build({
    entryPoints: [
      fileURLToPath(
        new URL('../size-checks/vuefire-firestore.js', import.meta.url)
      ),
    ],
    bundle: true,
    external: ['firebase/*'],
    format: 'esm',
    minify: true,
    metafile: true,
    write: false,
  })

  const inputs = Object.values(metafile.outputs)
    .flatMap((output) => Object.entries(output.inputs))
    .filter(([, info]) => info.bytesInOutput > 0)
    .map(([path]) => path)

  expect(inputs).toContainEqual(expect.stringContaining('@vue/reactivity/'))
  expect(inputs).not.toContainEqual(
    expect.stringContaining('@vue/runtime-dom/')
  )
})

it('leaves useCollectionMap() out of apps that do not use it', async () => {
  async function bundle(name: string) {
    const { outputFiles } = await build({
      stdin: {
        contents: `export { ${name} } from './src/index'`,
        resolveDir: fileURLToPath(new URL('..', import.meta.url)),
      },
      bundle: true,
      external: ['firebase/*', 'vue', 'vue-demi'],
      format: 'esm',
      write: false,
    })
    return outputFiles[0]!.text
  }

  expect(await bundle('useCollectionMap')).toContain('toDocumentMap')
  expect(await bundle('useCollection')).not.toContain('toDocumentMap')
})
