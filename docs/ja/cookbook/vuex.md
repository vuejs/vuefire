---
description: Firebase のバインディングを Vue コンポーネントに置いたまま、ミューテーションで変更を Vuex ストアにコミットします。
---

# Vuex で VueFire を使う %{#Use-VueFire-with-Vuex}%

VueFire のバインディングはコンポーネントに置き、その結果は Vuex のミューテーションでストアに保存できます。リスナーは自身の ref を更新し、ストアはミューテーションを通じて変更されるため、この方法は Vuex の strict モードでも動作します。

## ストアを作成する %{#Create-the-store}%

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

[Vue アプリ](/ja/guide/getting-started.md#Setup)をマウントする前に、`app.use(store)` でストアをインストールします。

## ストアに必要なフィールドをコピーする %{#Copy-the-fields-your-store-needs}%

```vue
<script setup>
import { watchEffect } from 'vue'
import { useStore } from 'vuex'
import { collection } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

const store = useStore()
const todos = useCollection(collection(useFirestore(), 'todos'))

watchEffect(() => {
  const rows = todos.value.map(({ id, text }) => ({ id, text }))
  store.commit('replaceTodos', rows)
})
</script>

<template>
  <p>{{ store.state.todos.length }} todos</p>
</template>
```

明示的にマッピングすることで、VueFire の列挙不可の `id` が保持されます。購読は、このコンポーネントのアンマウント時に停止します。ルートをまたいで有効にしておきたい場合は、バインディングをルートコンポーネントに置いてください。サインアウト時には、ユーザー固有のデータをストアからクリアしてください。

編集を保存するには、[Firebase に書き込みます](/ja/guide/writing-data.md)。Pinia や既存の Vue の ref については、[ターゲットへのバインド](./subscriptions-external.md)を参照してください。
