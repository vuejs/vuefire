import { defineConfig, DefaultTheme } from 'vitepress'
import { version } from '../../package.json'
import {
  twitter,
  headTitle,
  headDescription,
  ogImage,
  ogUrl,
  contributing,
  github,
  releases,
} from './meta'

const rControl = /[\u0000-\u001f]/g
const rSpecial = /[\s~`!@#$%^&*()\-_+=[\]{}|\\;:"'“”‘’<>,.?/]+/g
const rCombining = /[\u0300-\u036F]/g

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

export default defineConfig({
  lang: 'en-US',
  title: headTitle,
  description: headDescription,

  markdown: {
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
    [
      'meta',
      {
        name: 'keywords',
        content:
          'Vue.js, Vue, Firebase, Firestore, Realtime Database, VueFire, pinia, authentication',
      },
    ],
    ['meta', { property: 'og:title', content: headTitle }],
    ['meta', { property: 'og:description', content: headDescription }],
    ['meta', { property: 'og:url', content: ogUrl }],
    ['meta', { property: 'og:image', content: ogImage }],
    ['meta', { name: 'twitter:title', content: headTitle }],
    ['meta', { name: 'twitter:description', content: headDescription }],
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
    editLink: {
      pattern: 'https://github.com/vuejs/vuefire/edit/main/docs/:path',
      text: 'Suggest changes to this page',
    },

    outline: [2, 3],

    socialLinks: [
      { icon: 'twitter', link: twitter },
      { icon: 'github', link: github },
    ],

    footer: {
      message: 'Released under the MIT License.',
      copyright:
        'Copyright © 2016-present Eduardo San Martin Morote and VueFire contributors',
    },

    carbonAds: {
      code: 'CK7DL23N',
      placement: 'vuefirevuejsorg',
    },

    algolia: {
      appId: 'O9WVPRF35B',
      apiKey: '7f026cbac6640bcf8b3f4c5f6f592d7b',
      indexName: 'vuefire',
      // algoliaOptions: { facetFilters: ['tags:guide,api'] },
    },

    nav: [
      { text: 'Guide', link: '/guide/' },
      { text: 'Nuxt', link: '/nuxt/getting-started', activeMatch: '^/nuxt/' },
      { text: 'API', link: '/api/', activeMatch: '^/api/' },
      {
        text: `v${version}`,
        items: [
          {
            text: 'Release Notes ',
            link: releases,
          },
          {
            text: 'Contributing ',
            link: contributing,
          },
          {
            text: 'VueFire 2.x ',
            link: 'https://v2.vuefire.vuejs.org',
          },
        ],
      },
    ],

    sidebar: {
      '/nuxt/': [
        sidebarNuxt(),
        sidebarGuide(),
        sidebarCookbook(),
        sidebarApi(),
      ],
      '/': [
        //
        sidebarGuide(),
        sidebarNuxt(),
        sidebarCookbook(),
        sidebarApi(),
      ],
    },
  },
})

type SidebarGroup = DefaultTheme.SidebarItem

function sidebarGuide(): SidebarGroup {
  return {
    text: 'Guide',
    collapsed: false,
    items: [
      {
        text: 'Why VueFire',
        link: '/guide/',
      },
      {
        text: 'Getting Started',
        link: '/guide/getting-started',
      },
      {
        text: 'Realtime Data',
        link: '/guide/realtime-data',
      },
      { text: 'Querying Data', link: '/guide/querying' },
      { text: 'Writing Data', link: '/guide/writing-data' },
      {
        text: 'Authentication',
        link: '/guide/auth',
      },
      {
        text: 'Storage',
        link: '/guide/storage',
      },
      {
        text: 'App Check',
        link: '/guide/app-check.md',
      },
      {
        text: 'Other Firebase Services',
        link: '/guide/other-firebase-services.md',
      },
      {
        text: 'SSR',
        link: '/guide/ssr',
      },
      {
        text: 'Options API',
        link: '/guide/options-api-realtime-data',
      },
      {
        text: 'Global Options',
        link: '/guide/global-options',
      },
      { text: 'Troubleshooting', link: '/guide/troubleshooting' },
      { text: 'Upgrade to 3.3', link: '/guide/upgrading' },
    ],
  }
}

function sidebarNuxt(): SidebarGroup {
  return {
    collapsed: false,
    text: 'Nuxt',
    items: [
      { text: 'Getting Started', link: '/nuxt/getting-started' },
      { text: 'Module Configuration', link: '/nuxt/configuration' },
      { text: 'Realtime Data', link: '/nuxt/realtime-data' },
      { text: 'Authentication', link: '/nuxt/auth' },
      { text: 'Cloud Storage', link: '/nuxt/storage' },
      { text: 'App Check', link: '/nuxt/app-check' },
      { text: 'Server-Side Rendering', link: '/nuxt/ssr' },
      { text: 'Local Emulators', link: '/nuxt/emulators' },
      { text: 'Environment Variables', link: '/nuxt/environment-variables' },
      { text: 'Deployment', link: '/nuxt/deployment' },
      { text: 'Upgrade to 1.2', link: '/nuxt/upgrading' },
    ],
  }
}

function sidebarCookbook(): SidebarGroup {
  return {
    collapsed: false,
    text: 'Cookbook',
    items: [
      {
        text: 'Cookbook Index',
        link: '/cookbook/',
      },
      { text: 'Local Emulators with Vue', link: '/cookbook/prototyping' },
      { text: 'Loading and Errors', link: '/cookbook/loading-state' },
      { text: 'Using Both Databases', link: '/cookbook/rtdb-and-firestore' },
      { text: 'Vuex', link: '/cookbook/vuex' },
      {
        text: 'Migration from VueFire 2',
        link: '/cookbook/migration-v2-v3',
      },
      {
        text: 'Pinia and Existing Refs',
        link: '/cookbook/subscriptions-external',
      },
    ],
  }
}

function sidebarApi(): SidebarGroup {
  return {
    text: 'API Reference',
    items: [
      { text: 'Package List', link: '/api/' },
      {
        text: 'nuxt-vuefire',
        link: '/api/nuxt-vuefire/',
      },
      { text: 'vuefire', link: '/api/vuefire/' },
    ],
  }
}
