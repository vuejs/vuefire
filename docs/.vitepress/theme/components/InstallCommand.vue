<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import { useData, withBase } from 'vitepress'

const { theme, site } = useData()
const nuxt = ref(false)
const command = computed(() =>
  nuxt.value
    ? 'pnpm add firebase vuefire nuxt-vuefire'
    : 'pnpm add vuefire firebase'
)
const copied = ref(false)
const error = ref(false)
let timeout: ReturnType<typeof setTimeout>
onUnmounted(() => clearTimeout(timeout))
function reset() {
  clearTimeout(timeout)
  copied.value = error.value = false
}
async function copy() {
  reset()
  try {
    const text = command.value
    await navigator.clipboard.writeText(text)
    if (text !== command.value) return
    copied.value = true
    timeout = setTimeout(reset, 2000)
  } catch {
    error.value = true
  }
}
</script>
<template>
  <div class="install">
    <select v-model="nuxt" :aria-label="theme.ui.target" @change="reset">
      <option :value="false">Vue</option>
      <option :value="true">Nuxt</option>
    </select>
    <template v-if="site.base !== '/next/'">
      <code>{{ command }}</code>
      <button :aria-label="theme.ui.copy" :title="theme.ui.copy" @click="copy">
        <svg
          viewBox="0 0 24 24"
          width="18"
          height="18"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          aria-hidden="true"
        >
          <path v-if="copied" d="m4 12 5 5 11-11" />
          <path v-else d="M8 8h13v13H8ZM4 15H3V3h12v1" />
        </svg>
      </button>
      <span role="status" class="status">{{
        copied ? theme.markdownActions.copied : error ? theme.ui.copyError : ''
      }}</span>
    </template>
    <a
      v-else
      :href="
        withBase(
          theme.localeBase +
            (nuxt ? 'nuxt' : 'guide') +
            '/getting-started.html#Installation'
        )
      "
      >{{ theme.ui.build }}</a
    >
  </div>
</template>
<style scoped>
.install {
  display: inline-flex;
  position: relative;
  align-items: center;
  margin-top: 18px;
  max-width: 100%;
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  font-size: 14px;
  text-align: left;
}
select,
button {
  cursor: pointer;
  padding: 0 12px;
  min-height: 44px;
  color: var(--vp-c-text-2);
}
select {
  background: transparent;
  appearance: auto;
  font-size: 13px;
  font-weight: 600;
  padding-right: 4px;
}
option {
  background: var(--vp-c-bg);
}
code,
a {
  padding: 0 12px;
  border-left: 1px solid var(--vp-c-divider);
  line-height: 1.6;
  overflow-wrap: anywhere;
}
code::before {
  content: '$ ';
  color: var(--vp-c-brand-1);
  user-select: none;
}
button {
  display: grid;
  place-items: center;
  font-size: 17px;
}
button:hover,
a {
  color: var(--vp-c-brand-1);
}
.status {
  position: absolute;
  top: 100%;
  right: 0;
  font-size: 12px;
  color: var(--vp-c-text-2);
}
@media (max-width: 500px) {
  .install {
    display: flex;
    font-size: 12px;
  }
  button {
    margin-left: auto;
  }
  code {
    padding: 0 7px;
  }
}
</style>
