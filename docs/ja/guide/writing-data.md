---
description: モジュール形式の Firebase SDK でデータを追加、更新、削除し、その変更を VueFire のバインディングで確認します。
---

# Firebase のデータを書き込む %{#Write-Firebase-data}%

VueFire は読み取り専用の ref を Firebase と同期させ続けます。変更は Firebase SDK を通じて行います。有効なリスナーが、他のクライアントからの変更も含めてリストを更新します。

## todo の追加、更新、削除 %{#Add-update-and-delete-todos}%

[VueFire を登録](./getting-started.md#Setup)したら、[使うデータベースのセットアップ手順](./getting-started.md#Collections-Lists)に従ってください。Realtime Database の場合は、その `databaseURL` を `src/firebase.js` に含めます。

例の上にあるボタンでデータベースを選び、そのコンポーネントを `src/App.vue` で使います。アプリが `todos` を読み書きできるエミュレーターかテスト用プロジェクトを使ってください。削除ボタンは、選択したデータベースから実際のレコードを削除します。

<FirebaseExample>

```vue
<script setup>
import { ref } from 'vue'
import { child, push, ref as dbRef, remove, update } from 'firebase/database'
import { useDatabase, useDatabaseList } from 'vuefire'

const source = dbRef(useDatabase(), 'todos')
const { data: todos, pending, error } = useDatabaseList(source)

const add = (text) => push(source, { text, done: false })
const toggle = (todo) => update(child(source, todo.id), { done: !todo.done })
const discard = (todo) => remove(child(source, todo.id))

const text = ref('')
const saving = ref(false)
const message = ref('')

async function save(action) {
  if (saving.value) return
  saving.value = true
  message.value = ''
  try {
    await action()
  } catch {
    message.value = 'Could not save. Check your connection and write permissions.'
  } finally {
    saving.value = false
  }
}

async function submit() {
  const value = text.value.trim()
  if (!value) return
  await save(async () => {
    await add(value)
    text.value = ''
  })
}
</script>

<template>
  <form @submit.prevent="submit">
    <label>New todo <input v-model="text" :disabled="saving" /></label>
    <button :disabled="saving || !text.trim()">Add</button>
  </form>
  <p v-if="message" role="alert">{{ message }}</p>
  <p v-if="error">Could not read the list. Check your read permissions.</p>
  <p v-else-if="pending">Loading…</p>
  <p v-else-if="!todos.length">No todos yet.</p>
  <ul v-else>
    <li v-for="todo in todos" :key="todo.id">
      {{ todo.text }}
      <button :disabled="saving" @click="save(() => toggle(todo))">
        {{ todo.done ? 'Reopen' : 'Complete' }}
      </button>
      <button :disabled="saving" @click="save(() => discard(todo))">Delete</button>
    </li>
  </ul>
</template>
```

```vue
<script setup>
import { ref } from 'vue'
import { addDoc, collection, deleteDoc, doc, updateDoc } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

const source = collection(useFirestore(), 'todos')
const { data: todos, pending, error } = useCollection(source)

const add = (text) => addDoc(source, { text, done: false })
const toggle = (todo) => updateDoc(doc(source, todo.id), { done: !todo.done })
const discard = (todo) => deleteDoc(doc(source, todo.id))

const text = ref('')
const saving = ref(false)
const message = ref('')

async function save(action) {
  if (saving.value) return
  saving.value = true
  message.value = ''
  try {
    await action()
  } catch {
    message.value = 'Could not save. Check your connection and write permissions.'
  } finally {
    saving.value = false
  }
}

async function submit() {
  const value = text.value.trim()
  if (!value) return
  await save(async () => {
    await add(value)
    text.value = ''
  })
}
</script>

<template>
  <form @submit.prevent="submit">
    <label>New todo <input v-model="text" :disabled="saving" /></label>
    <button :disabled="saving || !text.trim()">Add</button>
  </form>
  <p v-if="message" role="alert">{{ message }}</p>
  <p v-if="error">Could not read the list. Check your read permissions.</p>
  <p v-else-if="pending">Loading…</p>
  <p v-else-if="!todos.length">No todos yet.</p>
  <ul v-else>
    <li v-for="todo in todos" :key="todo.id">
      {{ todo.text }}
      <button :disabled="saving" @click="save(() => toggle(todo))">
        {{ todo.done ? 'Reopen' : 'Complete' }}
      </button>
      <button :disabled="saving" @click="save(() => discard(todo))">Delete</button>
    </li>
  </ul>
</template>
```

</FirebaseExample>

**Buy milk** を追加して完了にし、2 つ目のタブを開きます。どちらのタブにも **Reopen** が表示されるはずです。このテスト用の項目を削除し、両方のリストから消えることを確認してください。

## 書き込み操作の選び方 %{#Choose-a-write-operation}%

| 目的 | Realtime Database | Firestore |
| --- | --- | --- |
| 生成されたキーでレコードを作成する | `push` | `addDoc` |
| 既知のパスにあるデータを置き換える | `set` | `setDoc` |
| 特定のフィールドを変更する | `update` | `updateDoc` |
| レコードを削除する | `remove` | `deleteDoc` |

レコードの特定には、VueFire が提供するキーまたはドキュメント ID を使います。変更したフィールドが 1 つだけなら、バインドされたオブジェクト全体を送り返さないでください。Firestore の `updateDoc` は既存のドキュメントを必要とします。Realtime Database の update は、存在しないパスを作成することがあります。

## 失敗した書き込みの処理 %{#Handle-failed-writes}%

バインディングの `error` が表すのは読み取りの失敗です。書き込みの失敗は別途 catch してください。ローカルでの変更は、サーバーが書き込みを受け入れる前に UI に表示されることがあります。フォームをクリアしたり確認を表示したりするのは、書き込みの Promise を待ってからにしてください。

以前の値に依存する同時編集には、[Firestore のトランザクション](https://firebase.google.com/docs/firestore/manage-data/transactions)または [Realtime Database のトランザクション](https://firebase.google.com/docs/database/web/read-and-write#save_data_as_transactions)を使います。リストの一部を表示するには、[ソースを絞り込みます](./querying.md)。

## 参照 %{#References}%

Firestore の参照フィールドには、`DocumentReference` を書き込みます。VueFire は読み取り時に[その参照をたどる](./realtime-data.md#References-Firestore-only-)ことができます。Realtime Database では、関連するレコードのキーを保存し、そのパスに別途バインドします。

```js
import { doc, updateDoc } from 'firebase/firestore'
import { useFirestore } from 'vuefire'

const db = useFirestore()
function assignTodo(todoId, userId) {
  return updateDoc(doc(db, 'todos', todoId), {
    owner: doc(db, 'users', userId),
  })
}
```

## 位置と日付 %{#Locations-and-dates}%

地理座標と日付には、Firestore の `GeoPoint` 型と `Timestamp` 型を使います。この例では既存のドキュメントを更新します。

```js
import { doc, GeoPoint, Timestamp, updateDoc } from 'firebase/firestore'
import { useFirestore } from 'vuefire'

const event = doc(useFirestore(), 'events', 'first')
function scheduleEvent(date) {
  return updateDoc(event, {
    location: new GeoPoint(48.8588, 2.277),
    date: Timestamp.fromDate(date),
  })
}
```

## サーバータイムスタンプ %{#Server-timestamps}%

Firebase が書き込みを処理した時刻を記録するには、`serverTimestamp()` を使います。Realtime Database は Unix エポックからのミリ秒数を、Firestore は Timestamp を保存します。

<FirebaseExample>

```js
import { push, ref as dbRef, serverTimestamp } from 'firebase/database'
import { useDatabase } from 'vuefire'

const todos = dbRef(useDatabase(), 'todos')
function addTodo(text) {
  return push(todos, { text, done: false, createdAt: serverTimestamp() })
}
```

```js
import { addDoc, collection, serverTimestamp } from 'firebase/firestore'
import { useFirestore } from 'vuefire'

const todos = collection(useFirestore(), 'todos')
function addTodo(text) {
  return addDoc(todos, { text, done: false, createdAt: serverTimestamp() })
}
```

</FirebaseExample>
