// Build a local release preview without touching docs/api or the live Hosting output.
import { execFileSync } from 'node:child_process'
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  rmdirSync,
  writeFileSync,
} from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { selectGuide } from './select-guide.mjs'
import versions from '../docs/.vitepress/versions.json' with { type: 'json' }

const read = (file) => readFileSync(file, 'utf8')
const vitepress = fileURLToPath(
  new URL('./bin/vitepress.js', import.meta.resolve('vitepress/package.json'))
)
const out = resolve('temp/versioned-site')
mkdirSync('temp', { recursive: true })
const tag = 'v' + versions.stable.core
const released = execFileSync(
  'git',
  ['rev-parse', '--verify', tag + '^{commit}'],
  { encoding: 'utf8' }
).trim()
const sources = [
  'src',
  'packages/nuxt/src',
  'package.json',
  'packages/nuxt/package.json',
]
function run(args, env = {}) {
  execFileSync(process.execPath, args, {
    stdio: 'inherit',
    env: { ...process.env, ...env },
  })
}

// The archive shares a VitePress SSR directory, so lock before building it.
// Keep the backup outside staging in case the directory swap cannot roll back.
function finishPreview(candidate) {
  const lock = out + '.publishing'
  const backup = join(lock, 'previous')
  mkdirSync(lock)
  try {
    run(['scripts/docs-v2.mjs', join(candidate, 'v2')])
    run(['scripts/check-docs-versions.mjs', candidate])
    if (existsSync(out)) renameSync(out, backup)
    try {
      renameSync(candidate, out)
    } catch (error) {
      if (existsSync(backup)) renameSync(backup, out)
      throw error
    }
    rmSync(backup, { recursive: true, force: true })
  } finally {
    if (!existsSync(backup)) rmdirSync(lock)
  }
}

// Generate both API trees before rendering either menu, so a symbol that only
// exists on one side can link to the corresponding package index on the other.
const staging = mkdtempSync(resolve('temp/docs-'))
const candidate = join(staging, 'site')
try {
  for (const [channel, pair] of Object.entries(versions)) {
    const root = join(staging, channel)
    const docs = join(root, 'docs')
    mkdirSync(root, { recursive: true })
    if (channel === 'stable') {
      const archive = execFileSync(
        'git',
        ['archive', released, '--', ...sources],
        { maxBuffer: 16 * 1024 * 1024 }
      )
      execFileSync('tar', ['-xf', '-', '-C', root], { input: archive })
    } else {
      for (const file of sources)
        cpSync(file, join(root, file), { recursive: true })
    }
    for (const [file, number] of [
      ['package.json', pair.core],
      ['packages/nuxt/package.json', pair.nuxt],
    ]) {
      const path = join(root, file)
      const pkg = JSON.parse(read(path))
      if (channel === 'stable' && pkg.version !== number)
        throw Error(tag + ' does not contain ' + pkg.name + ' ' + number)
      // The repository manifests keep the released version until tagging.
      if (channel === 'next')
        writeFileSync(
          path,
          JSON.stringify({ ...pkg, version: number + '-next' })
        )
    }
    for (const file of [
      'typedoc.tsconfig.json',
      'typedoc-nuxt.d.ts',
      'typedoc-markdown.mjs',
      'run-typedoc.mjs',
    ]) {
      cpSync(join('scripts', file), join(root, 'scripts', file))
    }
    // The VitePress theme extends the current repository's TypeScript config.
    cpSync('tsconfig.json', join(root, 'tsconfig.json'))
    cpSync('README.md', join(root, 'README.md'))
    cpSync('docs', docs, {
      recursive: true,
      filter: (path) =>
        ![
          'docs/api',
          'docs/.vitepress/cache',
          'docs/.vitepress/dist',
          'docs/.vitepress/.temp',
        ].includes(path.replaceAll('\\', '/')),
    })
    for (const path of readdirSync(docs, { recursive: true })) {
      if (!path.endsWith('.md')) continue
      const file = join(docs, path)
      writeFileSync(file, selectGuide(read(file), channel, path))
    }
    run(
      [join(root, 'scripts/run-typedoc.mjs')],
      channel === 'stable' ? { GITHUB_SHA: released } : {}
    )
  }
  for (const channel of ['stable', 'next']) {
    const folder = channel === 'stable' ? candidate : join(candidate, 'next')
    run(
      [vitepress, 'build', join(staging, channel, 'docs'), '--outDir', folder],
      { VUEFIRE_DOCS_CHANNEL: channel }
    )
  }
  finishPreview(candidate)
} finally {
  rmSync(staging, { recursive: true, force: true })
}
console.log('Versioned preview built at', out)
