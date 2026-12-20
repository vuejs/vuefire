import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { selectGuide } from './select-guide.mjs'
import { previewPath } from '../docs/.vitepress/preview-path.ts'
import versions from '../docs/.vitepress/versions.json' with { type: 'json' }

const out = process.argv[2] || 'temp/versioned-site'
const read = (file) => readFileSync(join(out, file), 'utf8')
const origin = 'https://vuefire.vuejs.org'
const admin = '/nuxt/getting-started.html#Configuring-the-Admin-SDK'
const nextSite = new URL('/next/', origin)
assert.equal(previewPath(origin + admin, nextSite), admin)
assert.equal(previewPath(origin + '/next' + admin, nextSite), admin)
assert.equal(previewPath(origin + admin, new URL(origin)), admin)
assert.equal(previewPath(origin, nextSite), '/')
assert.equal(previewPath('//' + nextSite.host + admin, nextSite), admin)
assert.equal(
  previewPath(origin + '.example.org' + admin, nextSite),
  origin + '.example.org' + admin
)
const external = 'https://firebase.google.com/docs'
assert.equal(previewPath(external, nextSite), external)
const pages = readdirSync(out, { recursive: true })
  .filter((f) => f.endsWith('.html'))
  .map((f) => f.replaceAll('\\', '/'))
assert.throws(() => selectGuide('<!-- next -->', 'stable', 'test'), /Unclosed/)
assert.throws(
  () => selectGuide('<!-- next -->\n<!-- stable -->', 'next', 'test'),
  /Unexpected/
)
assert.throws(() => selectGuide('<!-- end -->', 'next', 'test'), /Unexpected/)
for (const channel of ['stable', 'next']) {
  const prefix = channel === 'stable' ? '' : 'next/'
  const pair = versions[channel]
  const index = read(prefix + 'llms.txt')
  assert(index.includes(pair.core) && index.includes(pair.nuxt), channel)
  assert(index.includes('](/' + prefix + 'llms-full.txt)'))
  const full = read(prefix + 'llms-full.txt')
  assert(full.includes('Source: /' + prefix + 'guide/getting-started.html'))
  assert(!index.includes(origin) && !full.includes(origin), channel)
  for (const locale of ['', 'de/', 'fr/', 'es/', 'ja/', 'zh/']) {
    const doc = (page) => read(prefix + locale + page + '.md')
    const next = channel === 'next'
    // Released features and migration instructions belong to both guides.
    for (const [path, feature] of [
      ['guide/getting-started', '`VueFire(app, options)`'],
      ['guide/options-api-realtime-data', '`VueFire(app, options)`'],
      ['cookbook/migration-v2-v3', '`VueFire(app, options)`'],
      ['guide/realtime-data', 'queryEqual()'],
      ['guide/ssr', 'VueFireVite'],
      ['guide/storage', 'await deleteObject()'],
      ['guide/upgrading', 'npm install vuefire@' + versions.stable.core],
      ['nuxt/auth', 'auth/login-blocked'],
      ['nuxt/configuration', 'firestorePayload: false'],
      ['nuxt/getting-started', 'Nuxt 3.6.2'],
      ['nuxt/ssr', 'AsyncLocalStorage'],
      [
        'nuxt/upgrading',
        'npm install nuxt-vuefire@' +
          versions.stable.nuxt +
          ' vuefire@' +
          versions.stable.core,
      ],
    ]) {
      assert(
        doc(path).includes(feature),
        prefix + locale + path + ' ' + feature
      )
    }
    // Only the development guide installs packages from the working tree.
    for (const [section, published, source] of [
      ['guide', 'npm i vuefire firebase', 'pnpm pack'],
      [
        'nuxt',
        'npm install firebase vuefire nuxt-vuefire',
        'pnpm -C packages/nuxt pack',
      ],
    ]) {
      const setup = doc(section + '/getting-started')
      assert.equal(
        setup.includes(published),
        !next,
        prefix + locale + published
      )
      assert.equal(setup.includes(source), next, prefix + locale + source)
    }
  }
  assert(!/<!-- (stable|next|end) -->/.test(full))
  assert(
    read(prefix + 'api/vuefire/functions/useDocument.md').includes(
      'github.com/vuejs/vuefire/blob/'
    )
  )
  // The function and its deprecated alias now share this anchor across
  // versions. The switcher must preserve it instead of redirecting it.
  const assets = prefix + 'assets/'
  const files = readdirSync(join(out, assets))
  for (const page of [
    'api/vuefire/functions/useStorageFile',
    'api/vuefire/variables/useStorageObject',
  ]) {
    assert(read(prefix + page + '.html').includes('id="deleteObject"'), page)
    const chunk = files.find(
      (f) =>
        f.startsWith(page.replaceAll('/', '_') + '.md.') &&
        f.endsWith('.lean.js')
    )
    assert(chunk, page)
    assert(!read(assets + chunk).includes('"#deleteObject":'), page)
  }
}
const broken = new Set()
for (const path of pages) {
  const html = read(path)
  const legacy = path.startsWith('v2/')
  const next = path.startsWith('next/')
  const url = new URL('/' + path.replace(/(^|\/)index.html$/, '$1'), origin)
  if (!path.endsWith('404.html')) {
    assert(html.includes('id="check-dark-mode"'), path + ' has no theme script')
    if (next || legacy)
      assert(
        html.includes('name="robots" content="noindex"'),
        path + ' is indexable'
      )
    if (!legacy) {
      if (html.includes('type="text/markdown"')) {
        const base = next ? '/next/' : '/'
        assert(
          html.includes(
            'type="text/markdown" href="/' +
              path.replace(/\.html$/, '.md') +
              '"'
          ),
          path
        )
        assert(
          html.includes('type="text/plain" href="' + base + 'llms.txt"'),
          path
        )
      }
      assert(
        html.includes('class="version-switch'),
        path + ' is missing the switcher'
      )
      assert(
        html.includes('rel="canonical" href="' + url.href + '"'),
        path + ' canonical URL'
      )
      assert(!html.includes('/next/next/'), path + ' duplicate base')
    }
  }
  for (const [, href] of html.matchAll(/<a\s[^>]*?href="([^"]+)"/g)) {
    const to = new URL(href, url)
    if (to.origin !== origin || !to.pathname.startsWith('/')) continue
    const file = decodeURIComponent(to.pathname.slice(1)).replace(
      /(^|\/)$/,
      '$1index.html'
    )
    if (!existsSync(join(out, file))) broken.add(path + ' -> ' + href)
  }
}
assert.deepEqual(
  [...broken].slice(0, 10),
  [],
  broken.size + ' broken page links'
)
console.log(
  'Verified version markers, all six languages and links on ' +
    pages.length +
    ' pages.'
)
