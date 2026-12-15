---
description: 在 Nuxt 页面中借助自动导入的 VueFire 组合式函数和响应式数据源，读取 Firestore 与 Realtime Database 数据。
---

# Nuxt 中的实时数据 %{#Realtime-data-in-Nuxt}%

[配置好模块](./getting-started.md#Configuration)之后，在组件的 `<script setup>` 中放入一个绑定即可。VueFire 会读取初始数据，在浏览器中监听变更，并在组件卸载时停止监听。

这些示例使用与快速开始指南相同的 `todos`。你可以配合[本地模拟器](./emulators.md)来试用。你的应用需要拥有每个数据源的读取权限，以及下方表单所需的写入权限。

## 筛选 Firestore 集合 %{#Filter-a-Firestore-collection}%

为 `todos` 中的每个文档设置一个名为 `text` 的字符串字段和一个名为 `done` 的布尔字段，并至少把一个文档的 `done` 设为 `false`。缺少该字段的文档会被 Firestore 从这个查询中排除。

```vue
<script setup>
import { collection, query, where } from 'firebase/firestore'

const db = useFirestore()
const openTodos = query(collection(db, 'todos'), where('done', '==', false))
const { data: todos, pending, error } = useCollection(openTodos, {
  ssrKey: 'open-todos',
})
</script>

<template>
  <p v-if="error">Could not read todos. Check your Firestore rules.</p>
  <p v-else-if="pending">Loading todos…</p>
  <p v-else-if="!todos.length">All done!</p>
  <ul v-else>
    <li v-for="todo in todos" :key="todo.id">{{ todo.text }}</li>
  </ul>
</template>
```

在控制台中把 `done` 改为 `true`，该条目就会从列表中消失。请为每个查询设置一个[不同的 SSR 键](./ssr.md#Choose-an-SSR-key)，尤其是当你显示来自同一个集合的多个列表时。

## 添加待办事项 %{#Add-a-todo}%

把这个表单保存为一个单独的 `AddTodo.vue` 组件，并在列表旁边渲染它。通过 Firebase SDK 写入数据，再由绑定来更新列表。如果再往数组中手动添加一份副本，就会与监听器的工作重复。

```vue
<script setup>
import { addDoc, collection } from 'firebase/firestore'

const todosRef = collection(useFirestore(), 'todos')
const text = ref('')
const saving = ref(false)
const message = ref('')

async function addTodo() {
  const value = text.value.trim()
  if (!value || saving.value) return
  saving.value = true
  message.value = ''
  try {
    await addDoc(todosRef, { text: value, done: false })
    text.value = ''
  } catch {
    message.value = 'Could not save this todo. Check your write permissions.'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <form @submit.prevent="addTodo">
    <label>New todo <input v-model="text" :disabled="saving" /></label>
    <button :disabled="saving || !text.trim()">Add todo</button>
    <p v-if="message" role="alert">{{ message }}</p>
  </form>
</template>
```

## 跟随路由参数 %{#Follow-a-route-parameter}%

对于位于 `app/pages/todos/[id].vue` 的页面，请使用一个计算出的数据源，让绑定在从一个待办事项导航到另一个时随之切换。在 Nuxt 3 中，请使用 `pages/todos/[id].vue`。

```vue
<script setup>
import { doc } from 'firebase/firestore'

const route = useRoute()
const db = useFirestore()
const source = computed(() => {
  const id = route.params.id
  return typeof id === 'string' && id ? doc(db, 'todos', id) : null
})
const { data: todo, pending, error } = useDocument(source)
</script>

<template>
  <p v-if="error">Could not read this todo.</p>
  <p v-else-if="pending">Loading todo…</p>
  <h1 v-else-if="todo">{{ todo.text }}</h1>
  <p v-else>Todo not found.</p>
</template>
```

## 读取 Realtime Database 列表 %{#Read-a-Realtime-Database-list}%

将 `vuefire.config.databaseURL` 设置为你的数据库 URL，并创建值为 `Buy milk` 的 `todos/first/text`。即使两者属于同一个项目，这个数据库也与 Firestore 相互独立。

```vue
<script setup>
import { ref as dbRef } from 'firebase/database'

const db = useDatabase()
const { data: todos, pending, error } = useDatabaseList(dbRef(db, 'todos'))
</script>

<template>
  <p v-if="error">Could not read todos. Check the database URL and rules.</p>
  <p v-else-if="pending">Loading todos…</p>
  <p v-else-if="!todos.length">No todos yet.</p>
  <ul v-else>
    <li v-for="todo in todos" :key="todo.id">{{ todo.text }}</li>
  </ul>
</template>
```

每个子节点的键名都会成为它的 `id`。如果只需要一条记录，请使用 `useDatabaseObject(dbRef(db, 'todos/first'))`。如需写入，请从 `firebase/database` 导入 `push`、`update` 或 `remove`。请参阅 [Realtime Database 写入示例](https://firebase.google.com/docs/database/web/read-and-write)以及 [VueFire 数据指南](/zh/guide/realtime-data.md)。
