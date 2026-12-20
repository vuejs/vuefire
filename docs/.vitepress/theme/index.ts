import { computed, h, onBeforeMount, provide } from 'vue'
import { dataSymbol, type Theme, useData, withBase } from 'vitepress'
import DefaultTheme from 'vitepress/theme'
import '../style/vars.css'
import '../style/code.css'
import '../style/navigation.css'
import '../style/home.css'
import HomeExamples from './components/HomeExamples.md'
import FirebaseExample from '../components/FirebaseExample.vue'
import RtdbLogo from '../components/RtdbLogo.vue'
import FirestoreLogo from '../components/FirestoreLogo.vue'
import MarkdownActions from './components/MarkdownActions.vue'
import MobileChapters from './components/MobileChapters.vue'
import VersionMenu from './components/VersionMenu.vue'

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
    // Language links for untranslated pages lead home. The version menu can
    // still link to the same API section in the other release.
    provide('vuefire-version-hash', data.hash)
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
    const { frontmatter, theme } = useData()
    return h(DefaultTheme.Layout, null, {
      'nav-bar-content-before': () => theme.value.versions && h(VersionMenu),
      'doc-before': () => {
        const path = frontmatter.value.markdownPath
        return path && h(MarkdownActions, { key: path, path: withBase(path) })
      },
      'home-hero-image': () => h(HomeExamples),
    })
  },
  enhanceApp({ app }) {
    app.component('MobileChapters', MobileChapters)
    app.component('FirebaseExample', FirebaseExample)
    app.component('RtdbLogo', RtdbLogo)
    app.component('FirestoreLogo', FirestoreLogo)
  },
} satisfies Theme
