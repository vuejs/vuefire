---
description: 既存の Vue の ref を VueFire のバインディングのターゲットとして渡し、Pinia ストアで購読の有効期間を管理します。
---

# 既存の ref に Firebase のデータをバインドする %{#Bind-Firebase-data-to-an-existing-ref}%

Vue の ref を再利用するには、それをバインディングの `target` として渡します。ソースが変わると、VueFire がその ref を更新します。リスナーは、それを作成したスコープに属します。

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

コンポーネント間でリストを共有するには、[Pinia のセットアップストア](https://pinia.vuejs.org/cookbook/composables.html#setup-stores)でバインディングを 1 つ作成します。ストアを使う前に、VueFire と Pinia をインストールしてください。

```js
import { defineStore } from 'pinia'
import { collection } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

export const useTodoStore = defineStore('todos', () => {
  const todos = useCollection(collection(useFirestore(), 'todos'))
  return { todos }
})
```

ストアは個々のコンポーネントよりも長く存続することがあります。ユーザー固有のデータには、サインアウト時に `null` になる[リアクティブなソース](../guide/realtime-data.md#Switch-subscriptions)を使い、ストアに前のユーザーのデータが残らないように `{ reset: true }` を渡してください。書き込みには [Firebase SDK](../guide/writing-data.md) を使い、コンポーネントの外でレンダリングする場合は[保留中の読み取りを await](../guide/ssr.md#Usage-outside-of-components) してください。
