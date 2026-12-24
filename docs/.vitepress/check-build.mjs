// Check the actual output served by Firebase Hosting, including generated TypeDoc pages.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { runInNewContext } from 'node:vm'
import { Window } from 'happy-dom'
import { tokenize } from './search.mjs'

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
const headings = (html) =>
  [...html.matchAll(/<h[1-6]\b[^>]*\bid="([^"]+)"/g)].map((m) => m[1])

assert.ok(read('robots.txt').includes('Sitemap: ' + site + 'sitemap.xml'))
assert.ok(index.includes(site + 'llms-full.txt'))

// Exercise the actual inline script after VitePress has rendered and minified it.
const preference = read('index.html').match(
  /<script data-locales="([^"]+)">([\s\S]*?)<\/script>/
)
assert.ok(preference, 'Missing language preference script')
const { document, Element, localStorage } = new Window({ url: site })
function visit(
  pathname,
  languages = ['it-CH', 'de-CH'],
  storage = localStorage
) {
  let redirect
  const listeners = {}
  runInNewContext(preference[2], {
    document: {
      currentScript: { dataset: { locales: preference[1] } },
      addEventListener(event, handler) {
        listeners[event] = handler
      },
    },
    Element,
    localStorage: storage,
    navigator: { languages },
    location: {
      origin: new URL(site).origin,
      pathname,
      search: '?from=docs',
      hash: '#top',
      replace(url) {
        redirect = url
      },
    },
  })
  return { redirect, ...listeners }
}

assert.equal(visit('/').redirect, '/de/?from=docs#top')
assert.equal(visit('/', ['en-US', 'fr']).redirect, undefined)
assert.equal(visit('/', ['zh-Hans']).redirect, '/zh/?from=docs#top')
localStorage.setItem('vuefire-docs-language', '//example.org')
assert.equal(visit('/', ['it']).redirect, undefined)
document.body.innerHTML =
  '<div class="VPNavBarTranslations"><a href="/fr/guide/auth.html"><span>Français</span></a></div>'
visit('/guide/auth.html').click({ target: document.querySelector('span') })
document.body.innerHTML = '<a href="/ja/">Japanese guide</a>'
visit('/fr/').click({ target: document.querySelector('a') })
assert.equal(visit('/').redirect, '/fr/?from=docs#top')
for (const path of ['/ja/', '/guide/auth.html', '/api/vuefire/']) {
  assert.equal(visit(path).redirect, undefined, path)
}
document.body.innerHTML =
  '<div class="VPNavBarExtra"><div class="translations"><a href="/">English</a></div></div>'
const english = document.querySelector('a')
for (const [event, options] of [
  ['click', {}],
  ['click', { ctrlKey: true }],
  ['click', { metaKey: true }],
  ['click', { shiftKey: true }],
  ['auxclick', { button: 1 }],
]) {
  localStorage.setItem('vuefire-docs-language', 'fr')
  visit('/fr/')[event]({ target: english, ...options })
  assert.equal(visit('/').redirect, undefined, JSON.stringify(options))
}
// Opening a context menu or downloading a link is not a language selection.
localStorage.setItem('vuefire-docs-language', 'fr')
visit('/fr/').auxclick({ target: english, button: 2 })
visit('/fr/').click({ target: english, altKey: true })
assert.equal(visit('/').redirect, '/fr/?from=docs#top')
document.body.innerHTML =
  '<div class="VPNavScreenTranslations"><a href="/es/">Español</a></div>'
visit('/').click({ target: document.querySelector('a') })
assert.equal(visit('/').redirect, '/es/?from=docs#top')
assert.equal(visit('/', ['de'], null).redirect, undefined)

// The theme must be correct before Vue hydrates, even if storage access throws.
const appearance = read('index.html').match(
  /<script id="check-dark-mode">([\s\S]*?)<\/script>/
)
assert.ok(appearance, 'Missing initial colour scheme script')
function startsDark(systemDark, preference) {
  const { classList } = document.documentElement
  classList.remove('dark')
  runInNewContext(appearance[1], {
    document,
    window: { matchMedia: () => ({ matches: systemDark }) },
    localStorage: {
      getItem() {
        if (preference === 'blocked') throw new Error('Storage disabled')
        return preference
      },
    },
  })
  return classList.contains('dark')
}
for (const systemDark of [true, false]) {
  assert.equal(startsDark(systemDark, 'blocked'), systemDark)
  assert.equal(startsDark(systemDark, 'auto'), systemDark)
  assert.equal(startsDark(systemDark, 'light'), false)
  assert.equal(startsDark(systemDark, 'dark'), true)
}

const sourceBase =
  'https://github.com/vuejs/vuefire/blob/' +
  (process.env.GITHUB_SHA || 'main') +
  '/'
for (const [page, source] of [
  ['vuefire/functions/useDocument', 'src/firestore/index.ts'],
  ['nuxt-vuefire/variables/default', 'packages/nuxt/src/module.ts'],
]) {
  assert.ok(
    read('api/' + page + '.md').includes(sourceBase + source + '#L'),
    'Missing API source link for ' + page
  )
}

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
  if (home || /^(guide|nuxt|cookbook|api|playground)\//.test(english)) {
    const nav = body.match(/<nav\b[^>]*\bVPNavBarMenu\b[^>]*>[\s\S]*?<\/nav>/)
    assert.ok(nav, path)
    if (home) {
      assert.ok(body.includes('id="home-examples"'), path)
      assert.ok(body.includes('useCollection'), path)
      document.body.innerHTML = body
      for (const user of ['posva', 'Tkkg1994']) {
        const href = 'https://github.com/sponsors/' + user
        const links = document.querySelectorAll(`a[href="${href}"]`)
        assert.equal(links.length, 1, `${path} should link once to ${href}`)
        assert.ok(links[0].textContent.includes('@' + user), path)
      }
    }
    document.body.innerHTML = nav[0]
    const base = locale ? `/${locale}/` : '/'
    const landing = (href) => {
      const file = href.replace(/\/$/, '/index.html')
      return existsSync(join(dist, base, file)) ? base + href : '/' + href
    }
    const links = [...document.querySelectorAll('.VPNavBarMenuLink')]
    assert.deepEqual(
      links.map((link) => link.getAttribute('href')),
      [
        landing('guide/'),
        landing('nuxt/getting-started.html'),
        landing('cookbook/'),
        base + 'api/',
        base + 'playground/',
      ],
      path
    )
    const section = english.split('/')[0]
    assert.deepEqual(
      links.flatMap((link, i) =>
        link.classList.contains('active') ? [i] : []
      ),
      home
        ? []
        : [['guide', 'nuxt', 'cookbook', 'api', 'playground'].indexOf(section)],
      path
    )
    if (!home && section !== 'playground') {
      const sidebar = body.match(
        /<nav\b[^>]*id="VPSidebarNav"[^>]*>[\s\S]*?<\/nav>/
      )
      assert.ok(sidebar, path)
      document.body.innerHTML = sidebar[0]
      const groupCount = document.querySelectorAll('.group').length
      if (section === 'api') assert.ok(groupCount >= 3, path)
      else
        assert.equal(
          groupCount,
          section === 'guide' ? 5 : section === 'nuxt' ? 4 : 1,
          path
        )
      const chapters = [...document.querySelectorAll('a')]
      assert.ok(chapters.length, path)
      for (const chapter of chapters) {
        const href = chapter.getAttribute('href')
        // A missing translation can still point to the same section in English.
        assert.ok(
          href.startsWith(base + section + '/') ||
            href.startsWith('/' + section + '/'),
          `${path} has a chapter from another section: ${href}`
        )
      }
    }
  }
  assert.ok(
    head.includes(`<html lang="${locale ? languages[locale] : 'en'}"`),
    'Wrong language on ' + path
  )
  assert.ok(
    existsSync(join(dist, english)),
    'Translation without an English page: ' + path
  )
  if (english === 'api/index.html') {
    assert.ok(body.includes('class="api-explorer"'), path)
    assert.ok(!body.includes('VPDocAsideOutline'), path)
    for (const name of readdirSync(join(dist, 'api/vuefire/functions')).filter(
      (f) => f.endsWith('.html')
    ))
      assert.ok(
        body.includes('href="/api/vuefire/functions/' + name + '"'),
        path + ' missing ' + name
      )
  }
  if (english.startsWith('api/vuefire/functions/')) {
    const name = english.split('/').at(-1).replace('.html', '')
    assert.ok(headings(body).includes('Function-' + name + '-'), path)
    const markdown = read(path.replace('.html', '.md'))
    if (markdown.includes('app.use(VueFire, {'))
      assert.match(markdown, /app\.use\(VueFire, \{\s*firebaseApp\b/, path)
    if (name === 'VueFireAppCheck')
      assert.ok(
        markdown.includes('provider: new ReCaptchaEnterpriseProvider('),
        path
      )
    if (name === 'useCollection') {
      assert.ok(
        body.indexOf('id="Example"') > 0 &&
          body.indexOf('id="Example"') < body.indexOf('id="Call-Signature"'),
        path
      )
      assert.ok(markdown.includes('Creates a reactive collection'), path)
      assert.ok(
        markdown.includes('](' + site + 'playground/#Playground)'),
        path
      )
    }
  }
  if (home || english === 'playground/index.html')
    assert.ok(body.includes('class="todos"'), path)
  const archived = head.includes('name="robots" content="noindex"')
  const hasActions = body.includes('class="markdown-actions"')
  assert.equal(hasActions, !archived && !home, path)
  if (archived) continue
  urls.add(url)
  if (!locale && !path.startsWith('api/')) {
    for (const key of Object.keys(languages)) {
      const translation = key + '/' + path
      assert.ok(existsSync(join(dist, translation)), 'Missing ' + translation)
      if (!home) {
        assert.deepEqual(
          headings(read(translation)),
          headings(body),
          'Heading links differ on ' + translation
        )
      }
    }
  }
  // Home pages in other languages are landing pages without a Markdown copy.
  if (locale && home) continue
  const md = path.replace(/\.html$/, '.md')
  if (
    english === 'guide/getting-started.html' ||
    english === 'nuxt/getting-started.html'
  ) {
    assert.match(
      body,
      /<details[^>]*>[\s\S]*?pnpm[\s\S]*?pack[\s\S]*?<\/details>/,
      path
    )
    assert.ok(
      body.includes('href="' + (locale ? '/' + locale : '') + '/playground/"'),
      path
    )
  }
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
const xml = read('sitemap.xml')
// Hand-written pages have git dates; generated API pages are not in git.
for (const [entry, url] of xml.matchAll(
  /<url><loc>([^<]+)<\/loc>.*?<\/url>/g
)) {
  const path = url.slice(site.length)
  const locale = localeOf(path)
  const english = locale ? path.slice(locale.length + 1) : path
  assert.equal(
    entry.includes('<lastmod>'),
    !path.startsWith('api/'),
    'Unexpected <lastmod> on ' + url
  )
  // Check each cluster, including the self-link and English fallback.
  const links = [...entry.matchAll(/hreflang="([^"]+)" href="([^"]+)"/g)]
  const expected = new Map()
  if (english === 'api/' || !english.startsWith('api/')) {
    expected.set('en', site + english)
    expected.set('x-default', site + english)
    for (const [key, lang] of Object.entries(languages))
      expected.set(lang, site + key + '/' + english)
  }
  assert.equal(links.length, expected.size, 'Wrong alternate count on ' + url)
  assert.deepEqual(
    new Map(links.map(([, lang, href]) => [lang, href])),
    expected,
    'Wrong alternate links on ' + url
  )
}
assert.deepEqual(new Set(sitemap), urls)

// Use the same MiniSearch version that VitePress used to build each index.
const MiniSearch = createRequire(import.meta.resolve('vitepress'))('minisearch')
const chunks = join(dist, 'assets/chunks')
const files = readdirSync(chunks)
for (const locale of ['root', ...Object.keys(languages)]) {
  const file = files.find(
    (name) =>
      name.startsWith(`@localSearchIndex${locale}.`) && name.endsWith('.js')
  )
  assert.ok(file, `Missing search index for ${locale}`)
  const { default: data } = await import(pathToFileURL(join(chunks, file)))
  const search = MiniSearch.loadJSON(data, {
    tokenize,
    fields: ['title', 'titles', 'text'],
    storeFields: ['title', 'titles'],
    // Match VitePress's ranking and the 16 results shown by VPLocalSearchBox.
    searchOptions: {
      fuzzy: 0.2,
      prefix: true,
      boost: { title: 4, text: 2, titles: 1 },
    },
  })
  const prefix = locale === 'root' ? '' : locale + '/'
  function checkResult(query, page, anchor = '') {
    const path = prefix + page
    const target = '/' + path + '#'
    const result = search
      .search(query)
      .slice(0, 16)
      .find(({ id }) =>
        anchor ? id === target + anchor : id.startsWith(target)
      )
    assert.ok(result, `Searching for ${query} should find ${path}`)
    assert.ok(headings(read(path)).includes(result.id.split('#')[1]), result.id)
  }
  for (const name of [
    'useCollection',
    'useDocument',
    'useDatabaseList',
    'useCurrentUser',
    'useStorageFile',
  ]) {
    const actual = search.search(name)[0]
    assert.equal(
      actual?.id,
      '/api/vuefire/functions/' + name + '.html#Function-' + name + '-',
      locale + ' ' + name
    )
    if (locale !== 'root')
      assert.ok(actual.titles[0].startsWith('API · '), locale)
  }
  if (locale !== 'root') {
    const plugin = search
      .search('databasePlugin')
      .find(({ id }) =>
        id.startsWith('/api/vuefire/functions/databasePlugin.html#')
      )
    assert.match(plugin?.title, /^databasePlugin\(\) \(.+\)$/, locale)
  }
  checkResult('nuxt', 'nuxt/getting-started.html')
  if (locale === 'zh') checkResult('重定向', 'nuxt/auth.html')
  if (locale === 'ja') {
    checkResult('認証', 'nuxt/auth.html')
    checkResult(
      'ユーザーの読み込みを待つ',
      'guide/auth.html',
      'Wait-for-the-user-to-be-loaded'
    )
  }
}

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
