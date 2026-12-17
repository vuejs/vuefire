// @vitest-environment node
import { execFileSync, execSync } from 'node:child_process'
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { expect, it } from 'vitest'

// Keep the consumer outside the workspace so hoisted dependencies cannot hide
// missing runtime dependencies in either package.
function loadPackage(name: string, source: string, probe: string) {
  const cwd = mkdtempSync(join(tmpdir(), 'vuefire-package-'))
  try {
    const archive = execSync('npm pack --offline --ignore-scripts --silent', {
      cwd: source,
      env: { ...process.env, npm_config_pack_destination: cwd },
      encoding: 'utf8',
    }).trim()
    const pkg = join(cwd, 'node_modules', name)
    mkdirSync(pkg, { recursive: true })
    // GNU tar on Windows cannot open an absolute `C:\` path for -C
    execFileSync(
      'tar',
      ['-xf', archive, '-C', `node_modules/${name}`, '--strip-components=1'],
      { cwd }
    )
    const manifest = JSON.parse(readFileSync(join(pkg, 'package.json'), 'utf8'))

    // Link only the package's runtime dependencies and the app's Vue/Firebase SDKs.
    for (const dep of Object.keys(manifest.dependencies)) {
      const target = join(pkg, 'node_modules', dep)
      mkdirSync(dirname(target), { recursive: true })
      symlinkSync(join(source, 'node_modules', dep), target, 'junction')
    }
    for (const peer of ['vue', 'firebase', 'firebase-admin']) {
      symlinkSync(
        resolve('node_modules', peer),
        join(cwd, 'node_modules', peer),
        'junction'
      )
    }

    return execFileSync(
      process.execPath,
      ['--input-type=module', '-e', probe],
      {
        cwd,
        encoding: 'utf8',
      }
    ).trim()
  } finally {
    rmSync(cwd, { recursive: true, force: true })
  }
}

it('loads vuefire/server and vuefire/vite without app dependencies on consola or Vite', () => {
  const result = loadPackage(
    'vuefire',
    resolve('.'),
    `
    import { createRequire } from 'node:module'
    import { ensureAdminApp } from 'vuefire/server'
    import { VueFireVite } from 'vuefire/vite'
    const require = createRequire(import.meta.url)
    if (VueFireVite().name !== require('vuefire/vite').VueFireVite().name) throw new Error('Vite entry mismatch')
    console.log(typeof ensureAdminApp, typeof require('vuefire/server').ensureAdminApp)
  `
  )
  expect(result).toBe('function function')
}, 30000)

it('loads nuxt-vuefire without a hoisted copy of consola', () => {
  const result = loadPackage(
    'nuxt-vuefire',
    resolve('packages/nuxt'),
    `
    import vuefire from 'nuxt-vuefire'
    console.log((await vuefire.getMeta()).name)
  `
  )
  expect(result).toBe('vuefire')
}, 30000)
