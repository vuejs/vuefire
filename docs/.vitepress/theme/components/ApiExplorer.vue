<script setup lang="ts">
import { computed, ref } from 'vue'
import { useData } from 'vitepress'
import { VPLink } from 'vitepress/theme'
import type { Strings } from '../../i18n'
type Group = { text: string; items: { text: string; link: string }[] }
const { theme, lang } = useData<{ ui: Strings['ui']; apiGroups: Group[] }>()
const input = ref<HTMLInputElement>()
const filter = ref('')
function clearFilter() {
  filter.value = ''
  input.value?.focus()
}
const groups = computed(() => {
  const query = filter.value.trim().toLowerCase()
  return theme.value.apiGroups
    .map((group) => ({
      ...group,
      id: group.items[0].text + '-group',
      items: group.items.filter(
        ({ text }) =>
          text.toLowerCase().includes(query) ||
          group.text.toLowerCase().includes(query)
      ),
    }))
    .filter((group) => group.items.length)
})
</script>
<template>
  <div class="api-explorer">
    <label
      ><span class="vpi-search" aria-hidden="true" /><input
        ref="input"
        v-model="filter"
        type="search"
        :aria-label="theme.ui.filter"
        :placeholder="theme.ui.filter"
    /></label>
    <small v-if="lang !== 'en'">API · {{ theme.ui.english }}</small>
    <p v-if="!groups.length" role="status">
      {{ theme.ui.noMatches }}
      <button @click="clearFilter">{{ theme.ui.clear }}</button>
    </p>
    <section v-for="group in groups" :key="group.text">
      <h2 :id="group.id">{{ group.text }}</h2>
      <div class="api-links">
        <VPLink
          v-for="entry in group.items"
          :key="entry.link"
          :href="entry.link"
          >{{ entry.text }}<span class="vpi-chevron-right" aria-hidden="true"
        /></VPLink>
      </div>
    </section>
    <h2 id="Modules">{{ theme.ui.packages }}</h2>
    <VPLink href="/api/vuefire/">vuefire</VPLink> ·
    <VPLink href="/api/nuxt-vuefire/">nuxt-vuefire</VPLink>
  </div>
</template>
<style scoped>
label {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  color: var(--vp-c-text-2);
}
label:focus-within {
  outline: 2px solid var(--vp-c-brand-1);
}
input {
  width: 100%;
  min-width: 0;
  outline: none;
}
input::placeholder {
  color: var(--vp-c-text-2);
}
button {
  color: var(--vp-c-brand-1);
  text-decoration: underline;
}
small {
  color: var(--vp-c-text-2);
}
.api-links {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr));
  column-gap: 26px;
}
.api-links a {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 45px;
  font: 14px/1.6 var(--vp-font-family-mono);
  overflow-wrap: anywhere;
  text-decoration: none;
  border-top: 1px solid var(--vp-c-divider);
}
.api-links a:hover {
  text-decoration: underline;
}
.api-links span {
  flex-shrink: 0;
}
</style>
