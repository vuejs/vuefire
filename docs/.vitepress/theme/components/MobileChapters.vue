<script setup lang="ts">
import { computed, inject, onMounted, onUnmounted, ref } from 'vue'
import { type DefaultTheme, useData } from 'vitepress'
import { VPLink } from 'vitepress/theme'

const props = defineProps<{ screenMenu?: boolean }>()

const { page, theme } = useData<
  DefaultTheme.Config & { localeBase: string; ui: { play: string } }
>()
const current = computed(
  () =>
    '/' + page.value.relativePath.replace(/\.md$/, '').replace(/\/index$/, '/')
)
const sections = computed(() => {
  const { nav, sidebar } = theme.value
  if (!nav || !sidebar || Array.isArray(sidebar)) return []
  return Object.entries(sidebar).flatMap(([path, groups]) => {
    // A section's landing page can link to English while its chapters are translated.
    const entry = nav.find(
      (item) => 'link' in item && item.activeMatch === `^${path}`
    )
    if (!entry || !('text' in entry) || !Array.isArray(groups) || !groups[0])
      return []
    return [{ path, label: entry.text, groups }]
  })
})
// VitePress mounts a fresh screen on each open. Only chapter links navigate.
const selected = ref<string>()
const section = computed(
  () =>
    sections.value.find(({ path }) =>
      (selected.value ?? current.value).startsWith(path)
    ) ?? sections.value[0]
)
const closeScreen = inject<() => void>('close-screen')

function onEscape(event: KeyboardEvent) {
  if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing)
    return
  if (document.querySelector('.VPLocalSearchBox')) return
  closeScreen?.()
  document.querySelector<HTMLButtonElement>('.VPNavBarHamburger')?.focus()
}

onMounted(() => {
  if (props.screenMenu) window.addEventListener('keydown', onEscape)
})
onUnmounted(() => window.removeEventListener('keydown', onEscape))
</script>

<template>
  <template v-if="screenMenu && section">
    <div class="mobile-sections">
      <button
        v-for="item in sections"
        :key="item.path"
        type="button"
        :aria-pressed="section.path === item.path"
        aria-controls="mobile-chapters"
        @click="selected = item.path"
      >
        {{ item.label }}
      </button>
      <VPLink :href="theme.localeBase + 'playground/'" @click="closeScreen">{{
        theme.ui.play
      }}</VPLink>
    </div>
    <section
      id="mobile-chapters"
      class="mobile-chapters"
      :aria-label="section.label"
    >
      <template v-for="group in section.groups" :key="group.text">
        <strong v-if="section.groups.length > 1">{{ group.text }}</strong>
        <VPLink
          v-for="chapter in group.items"
          :key="chapter.link"
          :href="chapter.link"
          :aria-current="chapter.link === current ? 'page' : undefined"
          @click="closeScreen"
        >
          {{ chapter.text }}
        </VPLink>
      </template>
    </section>
  </template>
</template>
