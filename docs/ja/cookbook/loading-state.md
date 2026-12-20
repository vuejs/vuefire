---
description: VueFire の pending と error の ref を使って、初回の読み込み、空の Firebase の結果、読み取りの失敗を区別します。
---

# 読み込み中、空、エラーの状態 %{#Loading-empty-and-error-states}%

コレクションは空の配列から始まります。空の状態を表示するかどうかを判断する前に、`pending` と `error` を確認してください。この例では、[VueFire を登録](/ja/guide/getting-started.md#Setup)し、`todos` という Firestore のコレクションを作成済みであることを前提としています。

```vue
<script setup>
import { collection } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

const { data: todos, pending, error } = useCollection(
  collection(useFirestore(), 'todos')
)
</script>

<template>
  <section aria-label="Todos" :aria-busy="pending">
    <p v-if="error" role="alert">Could not load todos. Check your access.</p>
    <p v-else-if="pending" role="status">Loading todos…</p>
    <p v-else-if="!todos.length">No todos yet. Add your first one.</p>
    <ul v-else>
      <li v-for="todo in todos" :key="todo.id">{{ todo.text }}</li>
    </ul>
  </section>
</template>
```

まず [Realtime Database を設定](../guide/getting-started.md#Collections-Lists)し、Firebase の設定に `databaseURL` を追加して、そのデータベースの `todos/first/text` に `Buy milk` を設定します。 Realtime Database の場合は、スクリプトを次のものに置き換え、テンプレートはそのまま使います。

```vue
<script setup>
import { ref as dbRef } from 'firebase/database'
import { useDatabase, useDatabaseList } from 'vuefire'

const { data: todos, pending, error } = useDatabaseList(
  dbRef(useDatabase(), 'todos')
)
</script>
```

## 状態をテストする %{#Test-the-states}%

1. 読み取り可能で空の `todos` ソースでアプリを開きます。初回の読み取りが終わると、空のメッセージが表示されるはずです。
2. [todo を追加](/ja/guide/writing-data.md)します。空のメッセージがリストに置き換わるはずです。
3. [ローカルエミュレーター](./prototyping.md)で読み取りを拒否して再読み込みします。アクセスに関するメッセージが表示されるはずです。ルールを元に戻して再読み込みし、復旧をテストしてください。

VueFire 3.3 以降では、権限が拒否されるとデータがクリアされます。エラーのチェックを空のチェックより先に行うのはこのためです。書き込みの失敗は、購読の失敗とは別物です。書き込みの失敗はフォームの submit ハンドラーで catch してください。
