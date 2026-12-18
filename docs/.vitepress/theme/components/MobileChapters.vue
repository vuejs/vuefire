<script setup lang="ts">
import { computed, inject, onMounted, onUnmounted } from 'vue'
import { useData } from 'vitepress'
import { useSidebar, VPLink } from 'vitepress/theme'

const props = defineProps<{ screenMenu?: boolean }>()

const { page } = useData()
const { sidebarGroups } = useSidebar()
const section = computed(() => sidebarGroups.value[0])
const current = computed(
  () =>
    '/' + page.value.relativePath.replace(/\.md$/, '').replace(/\/index$/, '/')
)
const closeScreen = inject<() => void>('close-screen')

function onEscape(event: KeyboardEvent) {
  if (event.key !== 'Escape') return
  closeScreen?.()
  document.querySelector<HTMLButtonElement>('.VPNavBarHamburger')?.focus()
}

onMounted(() => {
  if (props.screenMenu) window.addEventListener('keydown', onEscape)
})
onUnmounted(() => window.removeEventListener('keydown', onEscape))
</script>

<template>
  <section v-if="screenMenu && section" class="mobile-chapters">
    <h2>{{ section.text }}</h2>
    <VPLink
      v-for="chapter in section.items"
      :key="chapter.link"
      :href="chapter.link"
      :aria-current="chapter.link === current ? 'page' : undefined"
      @click="closeScreen"
    >
      {{ chapter.text }}
    </VPLink>
  </section>
</template>
