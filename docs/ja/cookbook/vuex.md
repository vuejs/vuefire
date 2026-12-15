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

`store.state.todos` をバインドするコンポーネントは 1 つだけマウントします。他のコンポーネントはストアから読み取ります。担当するコンポーネントをアンマウントすると、共有リストが空になります。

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

明示的にマッピングすることで、VueFire の列挙不可の `id` が保持されます。購読は、このコンポーネントのアンマウント時に停止します。ルートをまたいで有効にしておきたい場合は、バインディングをルートコンポーネントに置いてください。

非公開のタスクには `collection(db, "users", uid, "todos")` のようにユーザーごとのコレクションを使います。親からバインディングコンポーネントのテンプレート参照を通じて公開されたクリーンアップ関数を呼び出せます。 ユーザー固有のデータを扱う場合は、サインアウト時やアカウントを切り替える前に `clearUserTodos()` を呼び出します。保留中の更新で前のユーザーのデータが復元されないように、まずコピー処理を停止します。次のユーザー用に新しいインスタンスをマウントする前に、現在のコンポーネントをアンマウントしてください。各インスタンスは 1 つのバインディングと 1 つのコピー処理だけを管理します。

編集を保存するには、[Firebase に書き込みます](/ja/guide/writing-data.md)。Pinia や既存の Vue の ref については、[ターゲットへのバインド](./subscriptions-external.md)を参照してください。
