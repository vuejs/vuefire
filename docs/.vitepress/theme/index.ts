import { computed, h, provide, watch } from 'vue'
import { useAppearanceSwitch } from '../appearance'
import { dataSymbol, type Theme, useData, withBase } from 'vitepress'
import DefaultTheme from 'vitepress/theme'
import '../style/vars.css'
import '../style/code.css'
import '../style/navigation.css'
import '../style/home.css'
import TodoDemo from './components/TodoDemo.vue'
import InstallCommand from './components/InstallCommand.vue'
import ApiExplorer from './components/ApiExplorer.vue'
import { provideDemo } from './components/demo'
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
    const resetDemo = provideDemo()
    watch(data.lang, resetDemo)
    useAppearanceSwitch(data.isDark)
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
      'home-hero-actions-after': () => h(InstallCommand),
      'home-hero-image': () => h(TodoDemo, { compact: true }),
    })
  },
  enhanceApp({ app }) {
    app.component('TodoDemo', TodoDemo)
    app.component('ApiExplorer', ApiExplorer)
    app.component('MobileChapters', MobileChapters)
    app.component('FirebaseExample', FirebaseExample)
    app.component('RtdbLogo', RtdbLogo)
    app.component('FirestoreLogo', FirestoreLogo)
  },
} satisfies Theme
