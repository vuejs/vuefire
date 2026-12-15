// Check the actual output served by Firebase Hosting, including generated TypeDoc pages.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const dist = fileURLToPath(new URL('./dist/', import.meta.url))
const read = (path) => readFileSync(join(dist, path), 'utf8')
const site = 'https://vuefire.vuejs.org/'
const index = read('llms.txt')
const full = read('llms-full.txt')
const sitemap = [...read('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(
  (match) => match[1]
)
const urls = new Set()
const descriptions = new Set()
// Translations live under these folders and mirror the English paths.
const languages = {
  de: 'de',
  fr: 'fr',
  zh: 'zh-Hans',
  ja: 'ja',
  es: 'es',
}
const localeOf = (path) =>
  Object.keys(languages).find((locale) => path.startsWith(locale + '/'))

assert.ok(read('robots.txt').includes('Sitemap: ' + site + 'sitemap.xml'))
assert.ok(index.includes(site + 'llms-full.txt'))

for (const file of readdirSync(dist, { recursive: true })) {
  const path = file.replaceAll('\\', '/')
  if (!path.endsWith('.html') || path === '404.html') continue

  const [head, body] = read(path).split('</head>')
  const url = site + path.replace(/(^|\/)index\.html$/, '$1')
  const description = head.match(
    /<meta name="description" content="([^"]+)"/
  )?.[1]
  assert.ok(
    description && !descriptions.has(description),
    'Missing or duplicate description on ' + path
  )
  descriptions.add(description)
  assert.ok(head.includes(`rel="canonical" href="${url}"`), path)
  assert.ok(head.includes(`property="og:url" content="${url}"`), path)
  const schema = head.match(
    /<script type="application\/ld\+json">(.*?)<\/script>/
  )?.[1]
  assert.ok(schema, path)
  assert.equal(JSON.parse(schema).url, url, path)

  const locale = localeOf(path)
  const english = locale ? path.slice(locale.length + 1) : path
  // Same-origin clicks use the client router and bypass Hosting redirects.
  for (const [, href] of body.matchAll(/<a\b[^>]*\bhref="(\/[^"]*)"/g)) {
    const target = new URL(href, site).pathname.replace(/\/$/, '/index.html')
    if (target.endsWith('.html'))
      assert.ok(
        existsSync(join(dist, target)),
        `${path} links to missing ${href}`
      )
  }
  const home = english === 'index.html'
  assert.ok(
    head.includes(`<html lang="${locale ? languages[locale] : 'en'}"`),
    'Wrong language on ' + path
  )
  assert.ok(
    existsSync(join(dist, english)),
    'Translation without an English page: ' + path
  )
  const archived = head.includes('name="robots" content="noindex"')
  const hasActions = body.includes('class="markdown-actions"')
  assert.equal(hasActions, !archived && !home, path)
  if (archived) continue
  urls.add(url)
  // Home pages in other languages are landing pages without a Markdown copy.
  if (locale && home) continue
  const md = path.replace(/\.html$/, '.md')
  if (hasActions) assert.ok(body.includes(`href="/${md}"`), path)
  const content = read(md)
  assert.ok(
    head.includes(`rel="alternate" type="text/markdown" href="${site}${md}"`),
    path
  )
  assert.ok(
    head.includes(`rel="describedby" type="text/plain" href="${site}llms.txt"`),
    path
  )
  assert.doesNotMatch(
    content,
    /<!--\s*@include:|^<\/?FirebaseExample|^:::/m,
    md
  )
  // The AI indexes only list the English pages.
  assert.equal(full.includes(content), !locale, md)
}

assert.equal(sitemap.length, urls.size)
// Every page with translations points readers of other languages to English.
const xml = read('sitemap.xml')
assert.equal(
  (xml.match(/hreflang="x-default"/g) || []).length,
  (xml.match(/hreflang="en"/g) || []).length,
  'Every translated page needs an x-default alternate'
)
// Hand-written pages have git dates; generated API pages are not in git.
for (const [entry, url] of xml.matchAll(/<url><loc>([^<]+)<\/loc>.*?<\/url>/g))
  assert.equal(
    entry.includes('<lastmod>'),
    !url.startsWith(site + 'api/'),
    'Unexpected <lastmod> on ' + url
  )
for (const [, url] of xml.matchAll(/hreflang="x-default" href="([^"]+)"/g))
  assert.ok(
    !localeOf(url.slice(site.length)),
    'x-default must be English: ' + url
  )
assert.deepEqual(new Set(sitemap), urls)

for (const path of [
  'guide/index.md',
  'guide/getting-started.md',
  'nuxt/getting-started.md',
  'api/vuefire/index.md',
  'api/nuxt-vuefire/index.md',
]) {
  assert.ok(index.includes(site + path), path)
}
// Both pages must be present before comparing their positions.
assert.ok(
  index.indexOf(site + 'guide/index.md') <
    index.indexOf(site + 'guide/getting-started.md'),
  'llms.txt lists the Vue introduction before its setup guide'
)
const setup = read('guide/getting-started.md')
assert.match(
  setup,
  /\*\*Realtime Database\*\*\n\n```vue[\s\S]*?useDatabaseList\(/
)
assert.match(setup, /\*\*Firestore\*\*\n\n```vue[\s\S]*?useCollection\(/)
const readme = readFileSync(new URL('../../README.md', import.meta.url), 'utf8')
const example = readme
  .replaceAll('\r\n', '\n')
  .match(
    /<!-- #region firestore-todos -->([\s\S]*?)<!-- #endregion firestore-todos -->/
  )?.[1]
  .trim()
assert.ok(example, 'Missing shared Firestore example in README.md')
assert.ok(setup.includes(example), 'Vue setup lost the shared example')
assert.ok(
  read('nuxt/getting-started.md').includes(example),
  'Nuxt setup lost the shared example'
)
console.log(
  `Checked ${descriptions.size} HTML pages and ${urls.size} Markdown exports.`
)
