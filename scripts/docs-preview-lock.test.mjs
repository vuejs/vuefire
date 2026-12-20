import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { withPreviewLock } from './docs-preview-lock.mjs'

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'vuefire-preview-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  return {
    out: join(root, 'site'),
    stage: () => mkdtempSync(join(root, 'build-')),
  }
}

test('a live owner keeps its lock and a failed build releases it', async (t) => {
  const { out, stage } = fixture(t)
  await assert.rejects(
    () =>
      withPreviewLock(out, stage(), async () => {
        await new Promise((resolve) => setImmediate(resolve))
        await assert.rejects(
          () => withPreviewLock(out, stage(), assert.fail),
          /already running/
        )
        throw new Error('validation failed')
      }),
    /validation failed/
  )
  assert(!existsSync(out + '.publishing'))
})

for (const installed of [false, true]) {
  test(
    'recover an interrupted swap with an existing output: ' + installed,
    async (t) => {
      const { out, stage } = fixture(t)
      const lockModule = new URL('./docs-preview-lock.mjs', import.meta.url)
      const child = spawnSync(process.execPath, [
        '--input-type=module',
        '-e',
        `
      import { withPreviewLock } from ${JSON.stringify(lockModule.href)}
      import { mkdirSync, writeFileSync } from 'node:fs'
      import { join } from 'node:path'
      await withPreviewLock(process.argv[1], process.argv[2], (backup) => {
        mkdirSync(backup)
        writeFileSync(join(backup, 'index.html'), 'previous')
        process.exit(42)
      })
    `,
        out,
        stage(),
      ])
      assert.equal(child.status, 42, child.stderr?.toString())
      if (installed) {
        mkdirSync(out)
        writeFileSync(join(out, 'index.html'), 'current')
      }
      const next = stage()
      await withPreviewLock(out, next, () => {
        const read = (folder) =>
          readFileSync(join(folder, 'index.html'), 'utf8')
        assert.equal(read(out), installed ? 'current' : 'previous')
        if (installed) assert.equal(read(next + '.previous'), 'previous')
      })
      assert(!existsSync(out + '.publishing'))
    }
  )
}
