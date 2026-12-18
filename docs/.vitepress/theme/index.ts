import { computed, h, onBeforeMount, provide } from 'vue'
import { dataSymbol, type Theme, useData, withBase } from 'vitepress'
import DefaultTheme from 'vitepress/theme'
import '../style/vars.css'
import '../style/code.css'
import '../style/navigation.css'
// import Layout from './Layout.vue'
// import HomeSponsors from '../components/HomeSponsors.vue'
import AsideSponsors from './components/AsideSponsors.vue'
import FirebaseExample from '../components/FirebaseExample.vue'
import RtdbLogo from '../components/RtdbLogo.vue'
import FirestoreLogo from '../components/FirestoreLogo.vue'
import MarkdownActions from './components/MarkdownActions.vue'

export default {
  extends: DefaultTheme,
  setup() {
    const data = useData()
    // The static switches start unchecked. Vue leaves SSR attributes in place
    // during hydration until the first toggle.
    onBeforeMount(() => {
      for (const toggle of document.querySelectorAll('.VPSwitchAppearance')) {
        toggle.setAttribute('aria-checked', String(data.isDark.value))
      }
    })
    const useHome = computed(
      () => data.frontmatter.value.englishOnly || data.page.value.isNotFound
    )
    // VitePress builds both menus from the current path and hash. Neither
    // exists on the destination home page for untranslated content.
    provide(dataSymbol, {
      ...data,
      theme: computed(() =>
        useHome.value
          ? { ...data.theme.value, i18nRouting: false }
          : data.theme.value
      ),
      hash: computed(() => (useHome.value ? '' : data.hash.value)),
    })
  },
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
