import DefaultTheme from 'vitepress/theme'
import { useData } from 'vitepress'
import { h } from 'vue'
import { useAppearanceSwitch } from '../../../../docs/.vitepress/appearance'
import FirebaseExample from '../../../../docs/.vitepress/components/FirebaseExample.vue'
import RtdbLogo from '../../../../docs/.vitepress/components/RtdbLogo.vue'
import FirestoreLogo from '../../../../docs/.vitepress/components/FirestoreLogo.vue'
import './legacy.css'

function currentPage(path) {
  const [section, file] = path
    .replace(/index\.md$/, '')
    .replace('.md', '.html')
    .split('/')
  if (section === 'api')
    return file === 'vuefire.html' ? '/api/vuefire/' : '/api/'
  if (section === 'vuexfire') return '/cookbook/vuex.html'
  if (section === 'cookbook')
    return file === 'ssr.html' ? '/guide/ssr.html' : '/cookbook/' + file
  if (section !== 'vuefire') return '/'
  if (file === 'upgrading-from-v1.html') return '/cookbook/migration-v2-v3.html'
  if (file === 'binding-subscriptions.html')
    return '/guide/options-api-realtime-data.html'
  return '/guide/' + file
}

export default {
  extends: DefaultTheme,
  setup() {
    useAppearanceSwitch(useData().isDark)
  },
  Layout() {
    const { page } = useData()
    return h(DefaultTheme.Layout, null, {
      'layout-top': () =>
        h('div', { class: 'archive' }, [
          'VueFire 2.x archive for Vue 2. ',
          h(
            'a',
            { href: currentPage(page.value.relativePath), target: '_self' },
            'Read the current docs'
          ),
        ]),
    })
  },
  enhanceApp({ app }) {
    app.component('FirebaseExample', FirebaseExample)
    app.component('FirestoreLogo', FirestoreLogo)
    app.component('RtdbLogo', RtdbLogo)
  },
}
