import { defineConfig } from 'vitepress'
import { transformHead } from '../../../docs/.vitepress/appearance'

function guide(section, upgrade) {
  return {
    text: section,
    items: [
      ['Introduction', ''],
      ['Getting started', 'getting-started'],
      ['Binding and subscriptions', 'binding-subscriptions'],
      ['Querying the database', 'querying'],
      ['Writing data', 'writing-data'],
      ['Upgrading from ' + upgrade, 'upgrading-from-' + upgrade],
    ].map(([text, page]) => ({
      text,
      link: '/' + section.toLowerCase() + '/' + page,
    })),
  }
}

export default defineConfig({
  title: 'VueFire 2.x',
  description: 'Archived VueFire and Vuexfire documentation for Vue 2.',
  srcDir: process.env.VUEFIRE_V2_SOURCE,
  outDir: process.env.VUEFIRE_V2_OUTPUT,
  cacheDir: 'temp/cache',
  base: '/v2/',
  transformHead,
  head: [
    ['meta', { name: 'robots', content: 'noindex' }],
    ['link', { rel: 'icon', href: '/v2/vuefire-logo.svg' }],
  ],
  markdown: { theme: { light: 'github-light', dark: 'github-dark' } },
  themeConfig: {
    logo: '/vuefire-logo.svg',
    aside: false,
    search: { provider: 'local' },
    nav: [
      { text: 'VueFire', link: '/vuefire/' },
      { text: 'Vuexfire', link: '/vuexfire/' },
      { text: 'API', link: '/api/' },
      { text: 'Cookbook', link: '/cookbook/' },
      { text: 'GitHub', link: 'https://github.com/vuejs/vuefire/tree/v2' },
    ],
    sidebar: [
      guide('VueFire', 'v1'),
      guide('Vuexfire', 'v2'),
      {
        text: 'API reference',
        items: [
          { text: 'Overview', link: '/api/' },
          { text: 'VueFire', link: '/api/vuefire' },
          { text: 'Vuexfire', link: '/api/vuexfire' },
        ],
      },
      {
        text: 'Cookbook',
        items: [
          { text: 'Introduction', link: '/cookbook/' },
          { text: 'Prototyping', link: '/cookbook/prototyping' },
          { text: 'RTDB and Firestore', link: '/cookbook/rtdb-and-firestore' },
          { text: 'Loading state', link: '/cookbook/loading-state' },
          { text: 'Server-side rendering', link: '/cookbook/ssr' },
        ],
      },
    ],
    examples: {
      label: 'Example database',
      database: 'Realtime Database example',
      firestore: 'Firestore example',
    },
    footer: {
      message:
        'MIT Licensed · Copyright © 2016–present Eduardo San Martin Morote',
    },
  },
})
