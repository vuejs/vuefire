---
description: 将已有的 Vue ref 作为 VueFire 绑定的目标传入，并在 Pinia store 中管理订阅的生命周期。
---

# 将 Firebase 数据绑定到已有的 ref %{#Bind-Firebase-data-to-an-existing-ref}%

如果要复用一个 Vue ref，请把它作为绑定的 `target` 传入。当数据源变化时，VueFire 会更新这个 ref。监听器属于创建它时所在的作用域。

```vue
<script setup>
import { ref } from 'vue'
import { collection } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

const todos = ref([])
const source = collection(useFirestore(), 'todos')
const { pending, error } = useCollection(source, { target: todos })
</script>

<template>
  <p v-if="error">Could not load todos.</p>
  <p v-else-if="pending">Loading…</p>
  <p v-else>{{ todos.length }} todos</p>
</template>
```

## Pinia %{#Pinia}%

在一个 [Pinia setup store](https://pinia.vuejs.org/cookbook/composables.html#setup-stores) 中创建一个绑定，就可以在多个组件之间共享同一个列表。在使用该 store 之前，请先安装 VueFire 和 Pinia。

```js
import { defineStore } from 'pinia'
import { collection } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

export const useTodoStore = defineStore('todos', () => {
  const todos = useCollection(collection(useFirestore(), 'todos'))
  return { todos }
})
```

store 的生命周期可能比单个组件更长。对于与用户相关的数据，请使用一个在退出登录时变为 `null` 的[响应式数据源](../guide/realtime-data.md#Switch-subscriptions)，并传入 `{ reset: true }`，这样 store 就不会保留上一个用户的数据。写入请使用 [Firebase SDK](../guide/writing-data.md)；在组件之外渲染时，请[等待未完成的读取](../guide/ssr.md#Usage-outside-of-components)。
