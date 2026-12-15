---
description: 自動インポートされる VueFire のコンポーザブルとリアクティブなソースを使って、Nuxt のページで Firestore と Realtime Database のデータを読み取ります。
---

# Nuxt でのリアルタイムデータ %{#Realtime-data-in-Nuxt}%

[モジュールを設定](./getting-started.md#Configuration)したら、コンポーネントの `<script setup>` にバインディングを置きます。VueFire は初期データを読み取り、ブラウザーで変更を監視し、コンポーネントのアンマウント時に監視を停止します。

これらの例では、はじめにのガイドと同じ `todos` を使います。[ローカルエミュレーター](./emulators.md)で試してみてください。アプリには、各ソースの読み取り権限と、以下のフォームのための書き込み権限が必要です。

## Firestore のコレクションを絞り込む %{#Filter-a-Firestore-collection}%

`todos` の各ドキュメントに、`text` という名前の文字列フィールドと、`done` という名前の真偽値フィールドを持たせます。少なくとも 1 つのドキュメントで `done` を `false` に設定してください。このクエリでは、フィールドがないドキュメントは Firestore によって除外されます。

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

コンソールで `done` を `true` に変更すると、その項目がリストから消えます。特に同じコレクションから複数のリストを表示する場合は、クエリごとに[個別の SSR キー](./ssr.md#Choose-an-SSR-key)を指定してください。

## todo を追加する %{#Add-a-todo}%

このフォームを別の `AddTodo.vue` コンポーネントとして保存し、リストの横に表示します。書き込みは Firebase SDK を通じて行い、リストの更新はバインディングに任せます。配列に自分でコピーを追加すると、リスナーと同じ処理を重複して行うことになります。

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

## ルートパラメーターに追従する %{#Follow-a-route-parameter}%

`app/pages/todos/[id].vue` のページでは、computed のソースを使うと、ある todo から別の todo へのナビゲーションにバインディングが追従します。Nuxt 3 では `pages/todos/[id].vue` を使います。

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

## Realtime Database のリストを読み取る %{#Read-a-Realtime-Database-list}%

`vuefire.config.databaseURL` にデータベースの URL を設定します。値が `Buy milk` の `todos/first/text` を作成してください。このデータベースは、同じプロジェクトに属している場合でも Firestore とは別物です。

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

各子要素のキーがその `id` になります。単一のレコードには `useDatabaseObject(dbRef(db, 'todos/first'))` を使います。書き込みには、`firebase/database` から `push`、`update`、`remove` をインポートします。[Realtime Database の書き込みの例](https://firebase.google.com/docs/database/web/read-and-write)と [VueFire のデータガイド](/ja/guide/realtime-data.md)を参照してください。
