<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { useData, withBase } from 'vitepress'
import HomeExamples from './HomeExamples.md'
import { useDemo } from './demo'
const props = defineProps<{ compact?: boolean }>()
const { theme } = useData()
const t = computed(() => theme.value.ui)
const { todos, database, add, reset } = useDemo()
const draft = ref('')
const output = ref<HTMLElement>()
const input = ref<HTMLInputElement>()
async function submit() {
  if (!props.compact && !draft.value.trim()) return
  add(draft.value)
  draft.value = ''
  await nextTick()
  if (output.value) output.value.scrollTop = output.value.scrollHeight
  input.value?.focus()
}
function resetList() {
  reset()
  draft.value = ''
  input.value?.focus()
}
function remove(index: number) {
  todos.value.splice(index, 1)
  input.value?.focus()
}
</script>
<template>
  <div class="demo" :class="{ compact }">
    <section v-if="!compact" class="editor">
      <div class="bar">
        <strong
          >{{ database ? 'Firestore' : 'Realtime Database' }}
          <code>/todos</code></strong
        >
        <button @click="resetList">
          {{ t.reset }}
        </button>
      </div>
      <form @submit.prevent="submit">
        <input
          ref="input"
          v-model="draft"
          :placeholder="t.newTodo"
          :aria-label="t.newTodo"
          maxlength="80"
        />
        <button class="add" :disabled="!draft.trim()">{{ t.add }}</button>
      </form>
      <div class="edit" v-for="(todo, i) in todos" :key="todo.id">
        <label :for="'todo-' + todo.id">{{ i + 1 }}</label>
        <input :id="'todo-' + todo.id" v-model="todo.text" maxlength="80" />
        <button
          :aria-label="t.remove + ' ' + (i + 1)"
          :title="t.remove"
          @click="remove(i)"
        >
          <svg viewBox="0 0 24 24">
            <path d="M3 6h18m-15 0 1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7" />
          </svg>
        </button>
      </div>
    </section>
    <div class="sample">
      <HomeExamples />
      <section class="output">
        <div class="bar">
          <strong
            ><svg viewBox="0 0 24 24">
              <rect x="2" y="4" width="20" height="13" rx="2" />
              <path d="M12 17v4m-5 0h10" /></svg
            >{{ t.preview }}</strong
          >
          <span>{{ t.simulation }}</span>
          <a v-if="compact" :href="withBase(theme.localeBase + 'playground/')"
            >{{ t.play
            }}<svg viewBox="0 0 24 24">
              <path d="M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5" /></svg
          ></a>
        </div>
        <div class="result">
          <div ref="output" class="todos" aria-live="polite">
            <p v-for="todo in todos" :key="todo.id">{{ todo.text }}</p>
            <span v-if="!todos.length">{{ t.empty }}</span>
          </div>
          <button v-if="compact" class="add" @click="submit">
            <svg viewBox="0 0 24 24"><path d="M4 12h16M12 4v16" /></svg
            >{{ t.add }}
          </button>
          <small aria-live="polite">todos.length = {{ todos.length }}</small>
        </div>
      </section>
    </div>
  </div>
</template>
<style scoped>
.demo {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.35fr);
  gap: 4%;
  align-items: start;
  margin: 32px 0;
}
.compact {
  display: block;
  margin: 0;
}
.sample {
  background: var(--vp-c-bg);
  border-radius: 14px;
  overflow: clip;
  outline: 1px solid var(--vp-c-divider);
  text-align: left;
}
.compact .sample {
  box-shadow: 0 14px 42px -15px rgba(22, 72, 52, 0.2);
}
.output {
  padding: 16px 22px 20px;
  border-top: 1px solid var(--vp-c-divider);
  font-size: 14px;
}
svg {
  width: 17px;
  height: 17px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
  flex-shrink: 0;
}
.bar,
.bar strong,
.bar a,
button,
form,
.edit {
  display: flex;
  align-items: center;
  gap: 8px;
}
.bar {
  gap: 12px;
  flex-wrap: wrap;
}
.bar strong {
  font-weight: 600;
}
.bar span,
small,
label {
  color: var(--vp-c-text-2);
  font-size: 12px;
}
.bar span {
  padding-left: 12px;
  border-left: 1px solid var(--vp-c-divider);
  line-height: 1.25;
}
.bar a,
.bar button {
  margin-left: auto;
  font-size: 13px;
  color: var(--vp-c-brand-1);
  font-weight: 600;
}
.bar a:hover {
  text-decoration: underline;
}
.result {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 0 10px;
  margin-top: 12px;
}
.todos {
  grid-row: 1/3;
  overflow-wrap: anywhere;
}
.compact .todos {
  max-height: 90px;
  overflow: auto;
  scrollbar-width: thin;
}
.todos p {
  margin: 0;
  line-height: 1.9;
}
.todos p::before {
  content: '';
  display: inline-block;
  background: var(--vp-c-brand-1);
  border-radius: 50%;
  width: 7px;
  height: 7px;
  margin: 0 10px 2px 0;
}
small {
  font: 12px/1.7 var(--vp-font-family-mono);
  text-align: center;
}
button {
  justify-content: center;
  color: var(--vp-c-brand-1);
  min-width: 40px;
  min-height: 40px;
}
.add {
  background: var(--vp-c-brand-soft);
  border-radius: 7px;
  padding: 0 12px;
  font-size: 14px;
  font-weight: 600;
  gap: 5px;
}
.add:hover:enabled,
form .add {
  background: var(--vp-c-brand-1);
  color: var(--vp-button-brand-text);
}
button:disabled {
  opacity: 0.65;
  cursor: default;
}
input {
  min-width: 0;
  flex: 1;
  padding: 8px 6px;
  border-bottom: 1px solid var(--vp-c-divider);
}
form input {
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  padding-inline: 12px;
}
input:focus-visible,
button:focus-visible {
  outline: 2px solid var(--vp-c-brand-1);
  outline-offset: 2px;
}
form,
.edit {
  margin: 12px 0;
}
@media (max-width: 959px) {
  .demo {
    grid-template-columns: minmax(0, 1fr);
    gap: 18px;
  }
}
@media (max-width: 575px) {
  .sample {
    display: flex;
    flex-direction: column;
  }
  .output {
    order: -1;
    padding: 12px 14px;
    font-size: 13px;
    border-top: none;
    border-bottom: 1px solid var(--vp-c-divider);
  }
  .bar {
    gap: 6px;
  }
  .bar span {
    padding-left: 6px;
    font-size: 11px;
  }
  .bar a {
    font-size: 12px;
  }
  .bar strong svg {
    display: none;
  }
  .add {
    font-size: 12px;
    padding-inline: 8px;
  }
  small {
    font-size: 10px;
  }
}
</style>
