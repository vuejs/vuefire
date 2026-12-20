import { onBeforeMount, type Ref } from 'vue'
import type { HeadConfig } from 'vitepress'

export function transformHead({ head }: { head: HeadConfig[] }) {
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
}

export function useAppearanceSwitch(isDark: Ref<boolean>) {
  // The static switches start unchecked. Vue leaves SSR attributes in place
  // during hydration until the first toggle.
  onBeforeMount(() => {
    for (const toggle of document.querySelectorAll('.VPSwitchAppearance')) {
      toggle.setAttribute('aria-checked', String(isDark.value))
    }
  })
}
