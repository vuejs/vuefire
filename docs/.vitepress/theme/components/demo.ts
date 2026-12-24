import { computed, inject, provide, ref, type InjectionKey } from 'vue'
import { useData } from 'vitepress'
import type { Strings } from '../../i18n'

type Todo = { id: number; text: string }
const demoKey: InjectionKey<ReturnType<typeof createDemo>> = Symbol('demo')

function createDemo() {
  const { theme } = useData<{ ui: Strings['ui'] }>()
  const labels = computed(() => {
    const t = theme.value.ui
    return [t.milk, t.plants, t.book, t.coffee, t.dog, t.call]
  })
  function initial(): Todo[] {
    return labels.value.slice(0, 2).map((text, id) => ({ id, text }))
  }
  const database = ref(1)
  const lists = ref([initial(), initial()])
  const todos = computed(() => lists.value[database.value])
  let nextId = 2
  function add(value?: string) {
    const text = value?.trim() || labels.value[nextId % labels.value.length]
    todos.value.push({ id: nextId++, text })
  }
  function reset() {
    lists.value = [initial(), initial()]
    nextId = 2
  }
  return { database, todos, add, reset }
}

// Scope sample data to one VitePress app, including during SSR.
export function provideDemo() {
  const demo = createDemo()
  provide(demoKey, demo)
  return demo.reset
}
export function useDemo() {
  return inject(demoKey)!
}
