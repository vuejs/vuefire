import { h } from 'vue'
import { type Theme, useData, withBase } from 'vitepress'
import DefaultTheme from 'vitepress/theme'
import '../style/vars.css'
import '../style/code.css'
// import Layout from './Layout.vue'
// import HomeSponsors from '../components/HomeSponsors.vue'
import AsideSponsors from './components/AsideSponsors.vue'
import FirebaseExample from '../components/FirebaseExample.vue'
import RtdbLogo from '../components/RtdbLogo.vue'
import FirestoreLogo from '../components/FirestoreLogo.vue'
import MarkdownActions from './components/MarkdownActions.vue'

export default {
  extends: DefaultTheme,
  Layout() {
    const { frontmatter } = useData()
    return h(DefaultTheme.Layout, null, {
      'doc-before': () => {
        const path = frontmatter.value.markdownPath
        return path && h(MarkdownActions, { key: path, path: withBase(path) })
      },
      // 'home-features-after': () => h(HomeSponsors),
      // 'aside-ads-before': () => h(AsideSponsors),
    })
  },
  enhanceApp({ app }) {
    // app.component('HomeSponsors', HomeSponsors)
    app.component('FirebaseExample', FirebaseExample)
    app.component('RtdbLogo', RtdbLogo)
    app.component('FirestoreLogo', FirestoreLogo)
  },
} satisfies Theme
