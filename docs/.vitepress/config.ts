import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, DefaultTheme } from 'vitepress'
import { version } from '../../package.json'
import { tokenize } from './search.mjs'
import { addPageMetadata, isCurrentPage } from './seo'
import {
  captureMarkdown,
  linkMarkdown,
  markdownPreview,
  writeMarkdown,
} from './markdown'
import {
  cookbookPages,
  guidePages,
  languages,
  nuxtPages,
  type LocaleKey,
  type PageLink,
  type Strings,
} from './i18n'
import {
  twitter,
  headTitle,
  headDescription,
  ogUrl,
  contributing,
  github,
  releases,
} from './meta'

const rControl = /[\u0000-\u001f]/g
const rSpecial = /[\s~`!@#$%^&*()\-_+=[\]{}|\\;:"'“”‘’<>,.?/]+/g
const rCombining = /[̀-ͯ]/g

/**
 * Default slugification function
 */
export const slugify = (str: string): string =>
  str
    .normalize('NFKD')
    // Remove accents
    .replace(rCombining, '')
    // Remove control characters
    .replace(rControl, '')
    // TypeDoc links to optional properties without the trailing question mark.
    .replace(/^([\w$]+)\?$/, '$1')
    // Replace special characters
    .replace(rSpecial, '-')
    // ensure it doesn't start with a number
    .replace(/^(\d)/, '_$1')

// The config runs before the helpers below are declared.
const docsDir = fileURLToPath(new URL('../', import.meta.url))

export default defineConfig({
  lang: 'en',
  title: headTitle,
  description: headDescription,
  // Git dates for the sitemap's <lastmod> and the page footer.
  lastUpdated: true,
  transformHead({ head }) {
    // VitePress 1.6 reads localStorage before checking the system colour scheme.
    const index = head.findIndex(
      ([tag, attrs]) => tag === 'script' && attrs.id === 'check-dark-mode'
    )
    if (index === -1) return
    const [, attrs, script] = head[index]
    // Replace the page's entry without modifying the shared site head.
    head[index] = [
      'script',
      attrs,
      `try {
        ${script}
      } catch {
        if (window.matchMedia?.('(prefers-color-scheme: dark)').matches)
          document.documentElement.classList.add('dark')
      }`,
    ]
  },
  transformPageData(page) {
    // The language menu should open a locale home for English-only pages.
    if (
      page.relativePath.startsWith('api/') ||
      !isCurrentPage(page.relativePath)
    )
      page.frontmatter.englishOnly = true
    // The API reference is generated on each build, so git has no useful date for it.
    if (page.relativePath.startsWith('api/')) delete page.lastUpdated
    addPageMetadata(page)
    linkMarkdown(page)
  },
  buildEnd: writeMarkdown,
  vite: { plugins: [markdownPreview] },
  sitemap: {
    hostname: ogUrl,
    transformItems: (items) =>
      items
        .filter(({ url }) => isCurrentPage(url))
        .map(({ lastmod, ...item }) =>
          item.url.startsWith('api/') ? item : { ...item, lastmod }
        )
        .map((item) => {
          // Show the English page to readers of any other language.
          const english = item.links?.find(({ lang }) => lang === 'en')
          return english
            ? {
                ...item,
                links: [
                  ...item.links!,
                  { lang: 'x-default', url: english.url },
                ],
              }
            : item
        }),
  },

  markdown: {
    config: captureMarkdown,
    theme: {
      dark: 'one-dark-pro',
      light: 'github-light',
    },

    attrs: {
      leftDelimiter: '%{',
      rightDelimiter: '}%',
    },

    anchor: {
      slugify,
    },
  },

  head: [
    // Choose the landing page before the English home renders.
    [
      'script',
      { 'data-locales': Object.keys(languages).join(' ') },
      readFileSync(join(docsDir, '.vitepress/language-preference.js'), 'utf8'),
    ],
    ['meta', { name: 'theme-color', content: '#ffca28' }],
    ['link', { rel: 'icon', href: '/logo.svg', type: 'image/svg+xml' }],
    [
      'link',
      {
        rel: 'alternate icon',
        href: '/favicon.ico',
        type: 'image/png',
        sizes: '16x16',
      },
    ],
    [
      'meta',
      {
        name: 'author',
        content: `Eduardo San Martin Morote (@posva) and contributors`,
      },
    ],
    ['link', { rel: 'mask-icon', href: '/logo.svg', color: '#ffffff' }],
    [
      'link',
      {
        rel: 'apple-touch-icon',
        href: '/apple-touch-icon.png',
        sizes: '180x180',
      },
    ],
  ],

  themeConfig: {
    logo: '/logo.svg',

    socialLinks: [
      { icon: 'twitter', link: twitter },
      { icon: 'github', link: github },
    ],

    carbonAds: {
      code: 'CK7DL23N',
      placement: 'vuefirevuejsorg',
    },

    search: {
      provider: 'local',
      options: {
        miniSearch: { options: { tokenize } },
        locales: Object.fromEntries(
          Object.entries(languages).map(([key, strings]) => [
            key,
            { translations: strings.search },
          ])
        ),
      },
    },
  },

  locales: Object.fromEntries(
    Object.entries(languages).map(([key, strings]) => [
      key,
      {
        label: strings.label,
        lang: strings.lang,
        description: strings.description,
        ...(key !== 'root' && { link: `/${key}/` }),
        themeConfig: localeThemeConfig(key as LocaleKey),
      },
    ])
  ),
})

type SidebarGroup = DefaultTheme.SidebarItem

/**
 * Link to the translated page when it exists and to the English page
 * otherwise, so a language can be translated one page at a time.
 */
function localize(locale: LocaleKey, link: string) {
  if (locale === 'root') return link
  const file = link.replace(/\/$/, '/index').replace(/^\//, '') + '.md'
  return existsSync(join(docsDir, locale, file)) ? `/${locale}${link}` : link
}

function localeThemeConfig(locale: LocaleKey) {
  const s = languages[locale]
  const base = locale === 'root' ? '/' : `/${locale}/`
  const item = (link: PageLink) => ({
    text: s.pages[link],
    link: localize(locale, link),
  })
  const guide = (): SidebarGroup => ({
    text: s.groups.guide,
    collapsed: false,
    items: guidePages.map(item),
  })
  const nuxt = (): SidebarGroup => ({
    text: 'Nuxt',
    collapsed: false,
    items: nuxtPages.map(item),
  })
  const cookbook = (): SidebarGroup => ({
    text: s.groups.cookbook,
    collapsed: false,
    items: cookbookPages.map(item),
  })
  // The API reference is generated from the source code, in English.
  const api = (): SidebarGroup => ({
    text: s.groups.api,
    items: [
      { text: s.pages['/api/'], link: '/api/' },
      { text: 'nuxt-vuefire', link: '/api/nuxt-vuefire/' },
      { text: 'vuefire', link: '/api/vuefire/' },
    ],
  })

  return {
    nav: [
      {
        text: s.nav.guide,
        link: localize(locale, '/guide/'),
        activeMatch: `^${base}guide/`,
      },
      {
        text: 'Nuxt',
        link: localize(locale, '/nuxt/getting-started'),
        activeMatch: `^${base}nuxt/`,
      },
      {
        text: s.groups.cookbook,
        link: localize(locale, '/cookbook/'),
        activeMatch: `^${base}cookbook/`,
      },
      { text: s.nav.api, link: '/api/', activeMatch: '^/api/' },
      {
        text: `v${version}`,
        items: [
          { text: s.nav.releaseNotes, link: releases },
          { text: s.nav.contributing, link: contributing },
          { text: 'VueFire 2.x', link: 'https://v2.vuefire.vuejs.org' },
        ],
      },
    ],

    sidebar: {
      [`${base}nuxt/`]: [nuxt(), guide(), cookbook(), api()],
      [`${base}cookbook/`]: [cookbook(), guide(), nuxt(), api()],
      '/api/': [api(), guide(), nuxt(), cookbook()],
      [base]: [guide(), nuxt(), cookbook(), api()],
    },

    editLink: {
      pattern: 'https://github.com/vuejs/vuefire/edit/main/docs/:path',
      text: s.theme.editLink,
    },
    footer: {
      message: s.theme.footerMessage,
      copyright: s.theme.footerCopyright,
    },
    outline: { level: [2, 3], label: s.theme.outline },
    docFooter: { prev: s.theme.prev, next: s.theme.next },
    lastUpdated: { text: s.theme.lastUpdated },
    returnToTopLabel: s.theme.returnToTop,
    sidebarMenuLabel: s.theme.sidebarMenu,
    darkModeSwitchLabel: s.theme.darkMode,
    lightModeSwitchTitle: s.theme.lightModeTitle,
    darkModeSwitchTitle: s.theme.darkModeTitle,
    langMenuLabel: s.theme.langMenu,
    skipToContentLabel: s.theme.skipToContent,
    notFound: {
      title: s.theme.notFoundTitle,
      quote: s.theme.notFoundQuote,
      linkLabel: s.theme.notFoundLink,
      linkText: s.theme.notFoundLink,
    },
    examples: s.examples,
    markdownActions: s.markdown,
  } satisfies DefaultTheme.Config & {
    examples: Strings['examples']
    markdownActions: Strings['markdown']
  }
}
