---
description: 在 Vue 中对 Firebase 查询进行筛选、排序和数量限制。把响应式查询传给 VueFire，筛选条件变化时结果会随之更新。
---

# 查询 Firebase 数据 %{#Query-Firebase-data}%

使用模块化的 Firebase SDK 对结果进行筛选、排序和数量限制。把得到的查询传给 VueFire，即可让结果保持同步。如果是 Nuxt 应用，请参阅 [Nuxt 中的实时数据](/zh/nuxt/realtime-data.md)。

请先完成 [Vue 插件](./getting-started.md#Setup)的配置。为每个待办事项设置一个 `text` 字符串和一个 `done` 布尔值。使用数据库按钮可以在 Realtime Database 和 Firestore 之间切换。

## 筛选 %{#Filtering}%

这个组件会显示未完成或已完成的待办事项。切换复选框时，计算出的查询会随之改变。VueFire 会先停止监听之前的查询，再绑定新的查询。

<FirebaseExample>

```vue
<script setup>
import { computed, ref } from 'vue'
import { equalTo, orderByChild, query, ref as dbRef } from 'firebase/database'
import { useDatabase, useDatabaseList } from 'vuefire'

const completed = ref(false)
const source = dbRef(useDatabase(), 'todos')
const filtered = computed(() =>
  query(source, orderByChild('done'), equalTo(completed.value))
)
const { data: todos, pending, error } = useDatabaseList(filtered, {
  ssrKey: 'filtered-todos',
})
</script>

<template>
  <label><input v-model="completed" type="checkbox" /> Show completed</label>
  <p v-if="error">Could not read todos. Check your query and permissions.</p>
  <p v-else-if="pending">Loading…</p>
  <p v-else-if="!todos.length">No matching todos.</p>
  <ul v-else>
    <li v-for="todo in todos" :key="todo.id">{{ todo.text }}</li>
  </ul>
</template>
```

```vue
<script setup>
import { computed, ref } from 'vue'
import { collection, query, where } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

const completed = ref(false)
const source = collection(useFirestore(), 'todos')
const filtered = computed(() =>
  query(source, where('done', '==', completed.value))
)
const { data: todos, pending, error } = useCollection(filtered, {
  ssrKey: 'filtered-todos',
})
</script>

<template>
  <label><input v-model="completed" type="checkbox" /> Show completed</label>
  <p v-if="error">Could not read todos. Check your query and permissions.</p>
  <p v-else-if="pending">Loading…</p>
  <p v-else-if="!todos.length">No matching todos.</p>
  <ul v-else>
    <li v-for="todo in todos" :key="todo.id">{{ todo.text }}</li>
  </ul>
</template>
```

</FirebaseExample>

两个示例都会排除没有布尔类型 `done` 字段的记录。如果列表一直为空，请检查字段类型以及所选的数据库。对于服务端渲染，请[为每个查询使用唯一的键](./ssr.md#Manual-SSR-keys)。

## 排序 %{#Sorting}%

如果要按字母顺序显示最多十个待办事项，请把筛选示例中 `<script setup>` 的内容替换为下面对应的代码，并从模板中删除复选框的 label。此时绑定使用 `firstTen` 代替 `filtered`，并且仍然提供 `todos`、`pending` 和 `error`。

<FirebaseExample>

```js
import { limitToFirst, orderByChild, query, ref as dbRef } from 'firebase/database'
import { useDatabase, useDatabaseList } from 'vuefire'

const source = dbRef(useDatabase(), 'todos')
const firstTen = query(source, orderByChild('text'), limitToFirst(10))
const { data: todos, pending, error } = useDatabaseList(firstTen, {
  ssrKey: 'first-ten',
})
```

```js
import { collection, limit, orderBy, query } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

const source = collection(useFirestore(), 'todos')
const firstTen = query(source, orderBy('text'), limit(10))
const { data: todos, pending, error } = useCollection(firstTen, {
  ssrKey: 'first-ten',
})
```

</FirebaseExample>

对于 Realtime Database，请[为你查询的字段建立索引](https://firebase.google.com/docs/database/security/indexing-data)。对于 Firestore，在组合使用筛选和排序时，请[检查索引要求](https://firebase.google.com/docs/firestore/query-data/indexing)。

## 一次性读取 %{#One-time-read}%

如果你只需要初始结果，请在 [VueFire 绑定](./realtime-data.md#Fetching-data-once)上设置 `once: true`。如果要在事件处理函数中显式读取，请使用同一个数据源调用 Firebase SDK。

<FirebaseExample>

```js
import { get } from 'firebase/database'

async function countTodos() {
  const snapshot = await get(source)
  return snapshot.size
}
```

```js
import { getDocs } from 'firebase/firestore'

async function countTodos() {
  const snapshot = await getDocs(source)
  return snapshot.size
}
```

</FirebaseExample>

接下来，[添加、更新和删除待办事项](./writing-data.md)。
