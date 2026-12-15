---
description: Vue で Firebase のクエリを絞り込み、並べ替え、件数を制限します。リアクティブなクエリを VueFire に渡すと、フィルターの変更に合わせて結果が更新されます。
---

# Firebase のデータをクエリする %{#Query-Firebase-data}%

結果の絞り込み、並べ替え、件数の制限には、モジュール形式の Firebase SDK を使います。作成したクエリを VueFire に渡すと、結果が同期され続けます。Nuxt アプリについては、[Nuxt でのリアルタイムデータ](/ja/nuxt/realtime-data.md)を参照してください。

まずは [Vue プラグイン](./getting-started.md#Setup)から始めてください。各 todo には文字列の `text` と真偽値の `done` を持たせます。データベースのボタンで Realtime Database と Firestore を切り替えられます。

## 絞り込み %{#Filtering}%

このコンポーネントは、未完了または完了済みの todo のどちらかを表示します。チェックボックスを切り替えると、computed のクエリが変わります。VueFire は新しいクエリをバインドする前に、前のクエリの監視を停止します。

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

どちらの例も、真偽値の `done` フィールドを持たないレコードは除外されます。リストが空のままの場合は、フィールドの型と選択しているデータベースを確認してください。サーバーレンダリングでは、[クエリごとに一意のキー](./ssr.md#Manual-SSR-keys)を使ってください。

## 並べ替え %{#Sorting}%

todo を最大 10 件までアルファベット順に表示するには、絞り込みの例の `<script setup>` の内容を、以下の対応するコードに置き換えます。テンプレートからはチェックボックスのラベルを削除してください。バインディングは `filtered` の代わりに `firstTen` を使うようになりますが、引き続き `todos`、`pending`、`error` を提供します。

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

Realtime Database では、[クエリ対象のフィールドにインデックスを作成](https://firebase.google.com/docs/database/security/indexing-data)してください。Firestore では、フィルターと並べ替えを組み合わせる場合に[インデックスの要件を確認](https://firebase.google.com/docs/firestore/query-data/indexing)してください。

## 一度だけの読み取り %{#One-time-read}%

最初の結果だけが必要な場合は、[VueFire のバインディング](./realtime-data.md#Fetching-data-once)に `once: true` を設定します。イベントハンドラーで明示的に読み取るには、同じソースを使って Firebase SDK を呼び出します。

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

次は、[todo の追加、更新、削除](./writing-data.md)に進みましょう。
