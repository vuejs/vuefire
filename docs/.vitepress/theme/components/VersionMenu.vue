<script setup lang="ts">
import { computed, inject, onMounted, onUnmounted, ref } from 'vue'
import { useData } from 'vitepress'
import type { Strings } from '../../i18n'
import { contributing, releases } from '../../meta'

type Packages = { core: string; nuxt: string }
const { site, theme, page, frontmatter, hash } = useData<{
  versions: { stable: Packages; next: Packages }
  versionMenu: Strings['nav']
}>()
const t = computed(() => theme.value.versionMenu)
const next = computed(() => site.value.base === '/next/')
const current = computed(() => (next.value ? 'next' : 'stable'))
const channels = ['stable', 'next'] as const
const menu = ref<HTMLDetailsElement>()
const mounted = ref(false)
const versionHash = inject('vuefire-version-hash', hash)

function url(file: string) {
  return file.replace(/(^|\/)index\.md$/, '$1').replace(/\.md$/, '.html')
}

const counterpart = computed(() => {
  const base = next.value ? '/' : '/next/'
  if (page.value.isNotFound) return base
  const fallback = frontmatter.value.otherVersionPath
  const target = base + url(fallback || page.value.relativePath)
  if (!mounted.value || fallback) return target
  const fragment = versionHash.value
  return target + (frontmatter.value.sectionLinks?.[fragment] ?? fragment)
})

// The archive has its own English-only routes and predates the Nuxt module.
const archive = computed(() => {
  const path = url(page.value.relativePath).replace(/^[a-z]{2}\//, '')
  if (
    /^guide\/(?:getting-started|querying|writing-data|upgrading-from-v1)\.html$/.test(
      path
    )
  )
    return '/v2/vuefire/' + path.slice(6)
  if (path === 'guide/realtime-data.html')
    return '/v2/vuefire/binding-subscriptions.html'
  if (path.startsWith('guide/')) return '/v2/vuefire/'
  if (
    /^cookbook\/(?:loading-state|prototyping|rtdb-and-firestore)\.html$/.test(
      path
    )
  )
    return '/v2/' + path
  if (path.startsWith('cookbook/')) return '/v2/cookbook/'
  if (path.startsWith('api/')) return '/v2/api/'
  return '/v2/'
})

function close() {
  if (menu.value) menu.value.open = false
}

function dismiss(event: Event) {
  if (menu.value?.open && !event.composedPath().includes(menu.value)) close()
}

function escape() {
  close()
  menu.value?.querySelector('summary')?.focus()
}

onMounted(() => {
  mounted.value = true
  document.addEventListener('pointerdown', dismiss)
  document.addEventListener('focusin', dismiss)
})
onUnmounted(() => {
  document.removeEventListener('pointerdown', dismiss)
  document.removeEventListener('focusin', dismiss)
})
</script>

<template>
  <details
    ref="menu"
    class="version-switch"
    :class="{ next }"
    @keydown.esc="escape"
  >
    <summary>
      <span class="visually-hidden">{{ t.versions }} · </span>
      <span v-if="next">{{ t.unreleased }}</span>
      <span :class="{ 'next-number': next }"
        >v{{ theme.versions[current].core }}</span
      >
      <span class="vpi-chevron-down" aria-hidden="true"></span>
    </summary>
    <!-- Each version is a separate VitePress build. Bypass the client router. -->
    <nav :aria-label="t.versions">
      <component
        v-for="channel in channels"
        :key="channel"
        :is="channel === current ? 'span' : 'a'"
        v-bind="
          channel === current
            ? { 'aria-current': 'page' }
            : { href: counterpart, target: '_self' }
        "
        class="version"
      >
        <strong>{{ channel === 'next' ? t.unreleased : t.stable }}</strong>
        <span
          >VueFire {{ theme.versions[channel].core }} · Nuxt VueFire
          {{ theme.versions[channel].nuxt }}</span
        >
      </component>
      <a :href="archive" target="_self">VueFire 2.x · {{ t.archive }}</a>
      <hr />
      <a :href="releases">{{ t.releaseNotes }}</a>
      <a :href="contributing">{{ t.contributing }}</a>
    </nav>
  </details>
</template>

<style scoped>
.version-switch {
  position: relative;
  margin-inline: 8px;
  font-size: 14px;
  font-variant-numeric: tabular-nums;
}

summary {
  display: flex;
  gap: 5px;
  align-items: center;
  min-height: 32px;
  padding: 0 9px;
  border-radius: 6px;
  color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
  cursor: pointer;
  font-size: 12px;
  font-weight: 650;
  list-style: none;
}

summary::-webkit-details-marker {
  display: none;
}

[open] summary .vpi-chevron-down {
  transform: rotate(-90deg);
}

nav {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  z-index: 2;
  width: min(296px, calc(100vw - 32px));
  max-height: calc(100dvh - var(--vp-nav-height) - 16px);
  overflow-y: auto;
  padding: 8px;
  border-radius: 12px;
  background: var(--vp-c-bg-elv);
  box-shadow: var(--vp-shadow-3);
  white-space: normal;
}

a,
.version {
  display: block;
  padding: 9px 12px;
  line-height: 1.5;
  border-radius: 6px;
}

a:hover,
a:focus-visible {
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-brand-1);
}

[aria-current] {
  color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
}

.version span {
  display: block;
  color: var(--vp-c-text-2);
  font-size: 13px;
}

hr {
  margin: 6px 12px;
  border: 0;
  border-top: 1px solid var(--vp-c-divider);
}

@media (max-width: 1040px) {
  .next-number {
    display: none;
  }
}

@media (max-width: 767px) {
  .version-switch {
    position: static;
    margin: 0;
  }

  summary {
    min-height: 40px;
  }

  nav {
    top: 100%;
    right: 16px;
  }
}
</style>
