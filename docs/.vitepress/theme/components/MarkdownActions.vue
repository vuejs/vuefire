<script setup lang="ts">
import { onUnmounted, ref } from 'vue'
import { useData } from 'vitepress'

const props = defineProps<{ path: string }>()
// Labels for the current language, from the locales in config.ts.
const { theme } = useData()
const t = theme.value.markdownActions
const href = props.path + (import.meta.env.DEV ? '?vuefire-markdown' : '')
const state = ref<'ready' | 'copying' | 'copied' | 'error'>('ready')
let timer: ReturnType<typeof setTimeout>
const controller = new AbortController()
onUnmounted(() => {
  controller.abort()
  clearTimeout(timer)
})

async function readMarkdown() {
  const response = await fetch(href, { signal: controller.signal })
  if (
    !response.ok ||
    response.headers.get('content-type')?.includes('text/html')
  ) {
    throw new Error('Markdown unavailable')
  }
  return response.text()
}

async function copyMarkdown() {
  clearTimeout(timer)
  state.value = 'copying'
  try {
    // Start the clipboard write within the click gesture, even on Safari.
    if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
      const text = readMarkdown().then(
        (source) => new Blob([source], { type: 'text/plain' })
      )
      await navigator.clipboard.write([
        new ClipboardItem({ 'text/plain': text }),
      ])
    } else {
      await navigator.clipboard.writeText(await readMarkdown())
    }
    if (controller.signal.aborted) return
    state.value = 'copied'
    timer = setTimeout(() => {
      state.value = 'ready'
    }, 2000)
  } catch {
    state.value = 'error'
  }
}
</script>

<template>
  <div class="markdown-actions">
    <button type="button" :disabled="state === 'copying'" @click="copyMarkdown">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path v-if="state === 'copied'" d="m4 12 5 5L20 6" />
        <g v-else>
          <rect x="8" y="8" width="13" height="13" rx="2" />
          <path d="M15 5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2" />
        </g>
      </svg>
      <span aria-live="polite">{{
        state === 'copied'
          ? t.copied
          : state === 'copying'
            ? t.copying
            : t.copy
      }}</span>
    </button>
    <a :href="href" target="_blank" rel="noopener">
      {{ t.view }}
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M14 4h6v6M20 4 10 14M10 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"
        />
      </svg>
    </a>
    <p v-if="state === 'error'" role="alert">
      {{ t.error }}
    </p>
  </div>
</template>

<style scoped>
.markdown-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 16px;
  color: var(--vp-c-text-2);
  font-size: 13px;
  font-weight: 500;
}

button,
a {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-height: 36px;
  padding: 0 10px;
  border-radius: 7px;
}

button {
  border: 1px solid var(--vp-c-divider);
  min-width: 150px;
  color: var(--vp-c-text-1);
}

button:disabled {
  cursor: progress;
}
button:enabled:hover,
a:hover {
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-brand-1);
}
button:focus-visible,
a:focus-visible {
  outline: 2px solid var(--vp-c-brand-1);
  outline-offset: 2px;
}
svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
@media (pointer: coarse) {
  button,
  a {
    min-height: 44px;
  }
}
@media (max-width: 359px) {
  button,
  a {
    padding: 0 4px;
    font-size: 12px;
  }
  button {
    min-width: 132px;
  }
}
</style>
