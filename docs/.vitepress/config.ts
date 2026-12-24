import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, DefaultTheme } from 'vitepress'
import { version } from '../../package.json'
import releasesByChannel from './versions.json'
import { transformHead } from './appearance'
import { apiGroups, functions as apiFunctions } from './api'
import { tokenize, includeApiResults } from './search.mjs'
import { addPageMetadata, isCurrentPage } from './seo'
import {
  apiSectionLinks,
  captureMarkdown,
  linkMarkdown,
  markdownPreview,
  writeMarkdown,
} from './markdown'
import {
  cookbookPages,
  englishPath,
  guidePages,
  languages,
  nuxtPages,
  type LocaleKey,
  type PageLink,
  type Strings,
} from './i18n'
import {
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
const channel = process.env.VUEFIRE_DOCS_CHANNEL
const versions = channel ? releasesByChannel : undefined
const next = channel === 'next'

export default defineConfig({
  base: next ? '/next/' : '/',
  lang: 'en',
  title: headTitle,
  description: headDescription,
  // Git dates for the sitemap's <lastmod> and the page footer.
  lastUpdated: !versions,
  transformHead,
  transformPageData(page) {
    // The language menu should open a locale home for English-only pages.
    if (
      (page.relativePath.startsWith('api/') &&
        page.relativePath !== 'api/index.md') ||
      !isCurrentPage(page.relativePath)
    )
      page.frontmatter.englishOnly = true
    // VitePress snapshots the outline on navigation, but filtering changes
    // the visible headings. Keep the directory's service sidebar instead.
    if (englishPath(page.relativePath) === 'api/index.md') {
      page.frontmatter.outline = false
      page.frontmatter.aside = false
    }
    // The API reference is generated on each build, so git has no useful date for it.
    if (page.relativePath.startsWith('api/')) delete page.lastUpdated
    addPageMetadata(page)
    if (next && isCurrentPage(page.relativePath)) {
      page.frontmatter.head.push([
        'meta',
        { name: 'robots', content: 'noindex' },
      ])
    }
    if (versions && page.relativePath.startsWith('api/')) {
      const other = join(docsDir, '../../', next ? 'stable' : 'next', 'docs')
      const counterpart = join(other, page.relativePath)
      if (!existsSync(counterpart)) {
        page.frontmatter.otherVersionPath =
          page.relativePath.split('/').slice(0, 2).join('/') + '/index.md'
      } else {
        const links = apiSectionLinks(
          readFileSync(join(docsDir, page.relativePath), 'utf8'),
          readFileSync(counterpart, 'utf8')
        )
        if (links) page.frontmatter.sectionLinks = links
      }
    }
    linkMarkdown(page)
  },
  buildEnd: writeMarkdown,
  vite: {
    plugins: [
      markdownPreview,
      includeApiResults(
        apiFunctions,
        next ? '/next/' : '/',
        Object.fromEntries(
          Object.entries(languages).map(([key, { ui }]) => [
            key,
            { english: ui.english, deprecated: ui.deprecated },
          ])
        )
      ),
    ],
  },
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
      {
        'data-locales': Object.keys(languages).join(' '),
        ...(next && { 'data-base': '/next/' }),
      },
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
    ...(versions && { versions }),
    logo: '/logo.svg',

    socialLinks: [{ icon: 'github', link: github }],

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

  const group = (text: string, links: readonly PageLink[]) => ({
    text,
    items: links.map(item),
  })
  const services = apiGroups(locale)
  return {
    localeBase: base,
    ui: s.ui,
    apiGroups: services,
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
      {
        text: s.nav.api,
        link: base + 'api/',
        activeMatch: '^' + base + 'api/',
      },
      {
        text: s.ui.play,
        link: base + 'playground/',
        activeMatch: '^' + base + 'playground/',
      },
      { component: 'MobileChapters' },
      ...(versions
        ? []
        : [
            {
              text: `v${version}`,
              items: [
                { text: s.nav.releaseNotes, link: releases },
                { text: s.nav.contributing, link: contributing },
                { text: 'VueFire 2.x', link: 'https://v2.vuefire.vuejs.org' },
              ],
            },
          ]),
    ],

    sidebar: {
      [`${base}guide/`]: [
        group(s.ui.start, guidePages.slice(0, 2)),
        group(s.ui.data, guidePages.slice(2, 5)),
        group(s.ui.services, guidePages.slice(5, 9)),
        group(s.ui.advanced, guidePages.slice(9, 12)),
        group(s.ui.resources, guidePages.slice(12)),
      ],
      [`${base}nuxt/`]: [
        group(s.ui.setup, nuxtPages.slice(0, 2)),
        group(s.ui.services, nuxtPages.slice(2, 6)),
        group(s.ui.advanced, nuxtPages.slice(6, 9)),
        group(s.ui.deploy, nuxtPages.slice(9)),
      ],
      [`${base}cookbook/`]: [
        {
          text: s.groups.cookbook,
          collapsed: false,
          items: cookbookPages.map(item),
        },
      ],
      // Localized overview, shared English TypeDoc reference.
      [base + 'api/']: [
        {
          text: s.groups.api,
          items: [{ text: s.ui.overview, link: base + 'api/' }],
        },
        ...services
          .map((group) => ({
            ...group,
            items: group.items.filter((item) => item.text.startsWith('use')),
          }))
          .filter((group) => group.items.length),
        {
          text: s.ui.packages,
          items: [
            { text: 'vuefire', link: '/api/vuefire/' },
            { text: 'nuxt-vuefire', link: '/api/nuxt-vuefire/' },
          ],
        },
      ],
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
    sponsors: s.sponsors,
    markdownActions: s.markdown,
    versionMenu: s.nav,
  } satisfies DefaultTheme.Config & {
    localeBase: string
    ui: Strings['ui']
    apiGroups: ReturnType<typeof apiGroups>
    examples: Strings['examples']
    sponsors: Strings['sponsors']
    markdownActions: Strings['markdown']
    versionMenu: Strings['nav']
  }
}
