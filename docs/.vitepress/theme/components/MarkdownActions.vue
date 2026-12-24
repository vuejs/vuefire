<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { useData, withBase } from 'vitepress'

const props = defineProps<{ path: string }>()
// Labels for the current language, from the locales in config.ts.
const { theme, page } = useData()
const section = theme.value.nav.find(
  (entry: { activeMatch?: string }) =>
    entry.activeMatch &&
    new RegExp(entry.activeMatch).test('/' + page.value.relativePath)
)
const service = theme.value.apiGroups?.find(
  (group: { items: { link: string }[] }) =>
    group.items.some(
      (item) => item.link + '.md' === '/' + page.value.relativePath
    )
)
const t = theme.value.markdownActions
const href = props.path + (import.meta.env.DEV ? '?vuefire-markdown' : '')
const dropdown = ref<HTMLDetailsElement>()
function close() {
  if (dropdown.value) dropdown.value.open = false
}
function escape() {
  close()
  dropdown.value?.querySelector('summary')?.focus()
}
function dismiss(event: Event) {
  if (dropdown.value?.open && !event.composedPath().includes(dropdown.value))
    close()
}
onMounted(() => {
  document.addEventListener('pointerdown', dismiss)
  document.addEventListener('focusin', dismiss)
})
onUnmounted(() => {
  document.removeEventListener('pointerdown', dismiss)
  document.removeEventListener('focusin', dismiss)
})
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
  <div class="doc-tools">
    <a
      v-if="section"
      :href="
        withBase(
          section.link.endsWith('/') ? section.link : section.link + '.html'
        )
      "
      >{{ section.text }}</a
    ><template v-if="service"
      ><span class="vpi-chevron-right" aria-hidden="true" /><span
        class="service"
        >{{ service.text }}</span
      ></template
    >
    <details ref="dropdown" class="markdown-actions" @keydown.esc="escape">
      <summary aria-label="Markdown">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 3h9l5 5v13H5ZM14 3v5h5m-10 5h6m-6 4h4" /></svg
        ><span>Markdown</span><span class="vpi-chevron-down" />
      </summary>
      <div class="actions-panel">
        <button
          type="button"
          :disabled="state === 'copying'"
          @click="copyMarkdown"
        >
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
    </details>
  </div>
</template>

<style scoped>
.doc-tools {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 18px;
  font-size: 14px;
  color: var(--vp-c-brand-1);
  font-weight: 550;
}
.service {
  color: var(--vp-c-text-2);
  overflow-wrap: anywhere;
}
.markdown-actions {
  margin-left: auto;
  position: relative;
  color: var(--vp-c-text-2);
  font-size: 13px;
}
summary {
  list-style: none;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  border-radius: 7px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  cursor: pointer;
  line-height: 20px;
}
summary::-webkit-details-marker {
  display: none;
}
summary:hover {
  color: var(--vp-c-brand-1);
}
.actions-panel {
  position: absolute;
  z-index: 5;
  top: calc(100% + 4px);
  right: 0;
  display: grid;
  gap: 4px;
  padding: 8px;
  background: var(--vp-c-bg);
  box-shadow: var(--vp-shadow-3);
  border: 1px solid var(--vp-c-divider);
  border-radius: 10px;
  width: max-content;
  max-width: min(84vw, 320px);
}
@media (max-width: 575px) {
  summary span:first-of-type {
    display: none;
  }
  summary {
    min-height: 40px;
  }
}

button,
.actions-panel a {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-height: 36px;
  padding: 0 10px;
  border-radius: 7px;
}

button {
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
@media (max-width: 439px) {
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
