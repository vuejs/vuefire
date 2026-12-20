import type { HeadConfig, PageData } from 'vitepress'
import { languages, localeOf } from './i18n'
import { headTitle, ogImage, ogUrl } from './meta'

// Keep historical links working without promoting obsolete Firebase APIs.
const archived = new Set([
  'guide/old_writing-data',
  'guide/upgrading-from-v1',
  '404',
])

export function isCurrentPage(path: string) {
  return !archived.has(path.replace(/^\//, '').replace(/\.(md|html)$/, ''))
}

export function pageUrl(path: string) {
  return new URL(
    path
      .replace(/^\//, '')
      .replace(/(^|\/)index\.md$/, '$1')
      .replace(/\.md$/, '.html'),
    ogUrl
  ).href
}

function apiDescription(path: string, title: string) {
  if (path === 'api/index.md')
    return 'Browse the TypeScript API for VueFire and Nuxt VueFire, including composables, plugins and configuration options.'
  if (path === 'api/nuxt-vuefire/index.md')
    return 'Look up Nuxt VueFire module settings and App Check provider options in the nuxt-vuefire TypeScript reference.'
  if (path === 'api/vuefire/index.md')
    return 'Find VueFire composables, plugin options and TypeScript types for Firebase in Vue applications.'

  const [, pkg, kind, file] = path.split('/')
  const symbol = file?.replace(/\.md$/, '') || title
  if (kind === 'functions')
    return `Look up the parameters, return value and TypeScript signatures of ${symbol}() in ${pkg}.`
  if (kind === 'interfaces')
    return `Explore the properties and TypeScript definitions of the ${symbol} interface in ${pkg}.`
  if (kind === 'type-aliases')
    return `Check the TypeScript definition of the ${symbol} type alias in ${pkg}.`
  return `Look up the exported ${symbol} value and its TypeScript type in ${pkg}.`
}

export function addPageMetadata(page: PageData) {
  const { relativePath: path, frontmatter } = page
  const strings = languages[localeOf(path)]
  const home = frontmatter.layout === 'home'
  const url = pageUrl(path)
  const title = home
    ? `${headTitle} | ${frontmatter.titleTemplate}`
    : `${page.title} | ${headTitle}`
  page.description ||= path.startsWith('api/')
    ? apiDescription(path, page.title)
    : strings.description
  const description = page.description
  const head: HeadConfig[] = (frontmatter.head ??= [])
  if (!isCurrentPage(path)) {
    head.push(['meta', { name: 'robots', content: 'noindex' }])
  }
  const schema = {
    '@context': 'https://schema.org',
    '@type': home ? 'WebSite' : 'TechArticle',
    name: page.title,
    url,
    description,
    inLanguage: strings.lang,
    ...(!home && {
      headline: page.title,
      isPartOf: { '@type': 'WebSite', name: headTitle, url: ogUrl },
    }),
  }
  head.push(
    ['link', { rel: 'canonical', href: url }],
    ['meta', { property: 'og:type', content: home ? 'website' : 'article' }],
    ['meta', { property: 'og:site_name', content: headTitle }],
    ['meta', { property: 'og:locale', content: strings.ogLocale }],
    ['meta', { property: 'og:title', content: title }],
    ['meta', { property: 'og:description', content: description }],
    ['meta', { property: 'og:url', content: url }],
    ['meta', { property: 'og:image', content: ogImage }],
    ['meta', { property: 'og:image:alt', content: 'VueFire logo' }],
    ['meta', { name: 'twitter:card', content: 'summary' }],
    [
      'script',
      { type: 'application/ld+json' },
      JSON.stringify(schema).replace(/</g, '\\u003c'),
    ]
  )
}
