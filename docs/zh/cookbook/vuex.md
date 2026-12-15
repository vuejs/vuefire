---
description: 将 Firebase 绑定保留在 Vue 组件中，并通过 mutation 把变更提交到 Vuex store。
---

# 在 Vuex 中使用 VueFire %{#Use-VueFire-with-Vuex}%

VueFire 绑定可以放在组件中，同时由一个 Vuex mutation 来存储结果。这种方式适用于 Vuex 的严格模式，因为监听器更新的是它自己的 ref，而 store 则通过 mutation 进行变更。

## 创建 store %{#Create-the-store}%

```js
// src/store.js
import { createStore } from 'vuex'

export const store = createStore({
  strict: true,
  state: () => ({ todos: [] }),
  mutations: {
    replaceTodos(state, todos) {
      state.todos = todos
    },
  },
})
```

在挂载你的 [Vue 应用](/zh/guide/getting-started.md#Setup)之前，使用 `app.use(store)` 安装该 store。

## 复制 store 需要的字段 %{#Copy-the-fields-your-store-needs}%

只能挂载一个负责绑定 `store.state.todos` 的组件，其他组件应从 store 读取数据。卸载负责绑定的组件会清空所有组件共享的列表。

```vue
<script setup>
import { onBeforeUnmount, watchEffect } from 'vue'
import { useStore } from 'vuex'
import { collection } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

const store = useStore()
const todos = useCollection(collection(useFirestore(), 'todos'))

const stopCopy = watchEffect(() => {
  const rows = todos.value.map(({ id, text }) => ({ id, text }))
  store.commit('replaceTodos', rows)
})

let cleared = false
function clearUserTodos() {
  if (cleared) return
  cleared = true
  stopCopy()
  todos.stop()
  store.commit('replaceTodos', [])
}

onBeforeUnmount(clearUserTodos)
defineExpose({ clearUserTodos })
</script>

<template>
  <p>{{ store.state.todos.length }} todos</p>
</template>
```

显式的映射会保留 VueFire 中不可枚举的 `id`。当这个组件卸载时，订阅就会停止。如果希望绑定在不同路由之间保持活跃，请把它放在根组件中。

对于私有待办事项，请为每个用户使用独立集合，例如 `collection(db, "users", uid, "todos")`。父组件可通过绑定组件的模板引用访问暴露的清理方法。 对于用户专属数据，退出登录或切换账号前请调用 `clearUserTodos()`。先停止复制数据的副作用，避免排队中的更新恢复上一位用户的数据。请先卸载当前组件，再为下一位用户挂载新实例。每个实例只管理一个绑定和一个复制副作用。

如果要保存编辑，请[写入 Firebase](/zh/guide/writing-data.md)。关于 Pinia 或已有的 Vue ref，请参阅[绑定到目标](./subscriptions-external.md)。
