---
description: 同じ Vue アプリで、共有の todo リストには Firestore を、ステータスメッセージには Realtime Database を使います。
---

# Vue で 2 つの Firebase データベースを使う %{#Use-both-Firebase-databases-in-Vue}%

アプリでは、共有の todo リストに Firestore を、別のステータスメッセージに Realtime Database を使うことができます。どちらの SDK も同じ Firebase アプリを使います。データとセキュリティルールはそれぞれ独立しています。

## データを準備する %{#Prepare-the-data}%

[VueFire を登録](/ja/guide/getting-started.md#Setup)してウェブ設定に `databaseURL` を設定するか、[両方のエミュレーターに接続](./prototyping.md)します。アプリにこの 2 つのソースの読み取りアクセスを与えてください。

| データベース | パス | データの例 |
| --- | --- | --- |
| Firestore | `todos/first` | `text` が `Buy milk` のドキュメント |
| Realtime Database | `status` | `message` が `Shopping today` のオブジェクト |

## 両方のソースを表示する %{#Display-both-sources}%

```vue
<script setup>
import { ref as dbRef } from 'firebase/database'
import { collection } from 'firebase/firestore'
import {
  useCollection,
  useDatabase,
  useDatabaseObject,
  useFirestore,
} from 'vuefire'

const status = useDatabaseObject(dbRef(useDatabase(), 'status'))
const todos = useCollection(collection(useFirestore(), 'todos'))
</script>

<template>
  <p v-if="status">{{ status.message }}</p>
  <ul>
    <li v-for="todo in todos" :key="todo.id">{{ todo.text }}</li>
  </ul>
</template>
```

`status/message` を変更し、リストは変わらずにメッセージだけが更新されることを確認します。次に、Firestore で todo を編集してください。ステータスの読み取りに失敗しても読み取り可能な todo が隠れないように、[読み込みとエラーの状態](./loading-state.md)はそれぞれ別に扱ってください。

一方のデータベースに書き込んでも、もう一方は更新されません。1 回のアトミックな書き込みが必要な場合は、一緒に変更する必要のあるレコードを同じデータベースに置いてください。
