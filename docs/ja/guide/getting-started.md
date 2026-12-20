---
description: Vue アプリに VueFire をインストールして Firebase を登録し、Firestore または Realtime Database の todo リストをリアルタイムに表示します。
---

# Vue ではじめる %{#Getting-Started-with-Vue}%

このガイドでは、Vue アプリを Firebase に接続して todo のリストを表示します。**Nuxt を使っていますか？** その場合は [Nuxt のセットアップガイド](/ja/nuxt/getting-started.md)に従ってください。Nuxt モジュールが VueFire を登録してくれます。

実際の Firebase プロジェクトを使わずに例を試すには、[ローカルエミュレーターを起動](/ja/cookbook/prototyping.md)してください。

## インストール %{#Installation}%

Vue プロジェクトに VueFire とモジュール形式の Firebase JS SDK をインストールします。VueFire は Vue 2.7 と Vue 3.2 以降、Firebase 9〜13 に対応しています。

<!-- stable -->
::: code-group

```sh [pnpm]
pnpm i vuefire firebase
```

```sh [yarn]
yarn add vuefire firebase
```

```sh [npm]
npm i vuefire firebase
```

:::
<!-- end -->

<!-- next -->
**VueFire 3.4（未リリース）** を試すには、[VueFire リポジトリ](https://github.com/vuejs/vuefire)をローカルにクローンし、Node.js 24 と pnpm で以下のコマンドを実行してください。

```sh
pnpm install --frozen-lockfile
pnpm run build
pnpm pack
```

Vue プロジェクトで、以下のパスを生成したアーカイブのパスに置き換えてください。

```sh
npm install firebase ./vuefire.tgz
```
<!-- end -->

## 使い方 %{#Usage}%

### セットアップ %{#Setup}%

[Firebase プロジェクトにウェブアプリを登録](https://firebase.google.com/docs/web/setup#register-app)します。そのアプリの Firebase 設定オブジェクトを `src/firebase.js` にコピーし、以下の例の値を置き換えてください。

```js
// src/firebase.js
import { initializeApp } from 'firebase/app'

export const firebaseApp = initializeApp({
  apiKey: '...',
  authDomain: '...',
  projectId: '...',
  appId: '...',
})
```

Vue 3 では、アプリをマウントする前に VueFire を登録します。Vue 2.7 を使っている場合は、代わりに [Vue 2 のセットアップ](#Vue-2)に従ってください。

```js{3,4,7}
// src/main.js
import { createApp } from 'vue'
import { VueFire } from 'vuefire'
import { firebaseApp } from './firebase'
import App from './App.vue'

createApp(App).use(VueFire, { firebaseApp }).mount('#app')
```

これで、コンポーネント内で `useFirestore()` や `useDatabase()` を呼び出せるようになります。[Authentication](./auth.md) や [App Check](./app-check.md) のモジュールは、アプリで必要な場合にだけ追加してください。

#### Vue 2 %{#Vue-2}%

アプリから `vue-demi` をインポートするため、直接依存関係に追加します。パッケージマネージャーがインストールスクリプトをスキップする場合は、インストール後に `npx vue-demi-switch 2.7` を実行してください。

::: code-group

```sh [pnpm]
pnpm add vue-demi
```

```sh [yarn]
yarn add vue-demi
```

```sh [npm]
npm install vue-demi
```

:::

Vue 2.7 では、`vue-demi` の `createApp()` を使い、返されたアプリに対して `VueFire` を直接呼び出します。Vue 2 の `app.use()` はグローバルな `Vue.use()` に処理を委ねるため、個々のアプリのインジェクションコンテキストが失われます。その結果、名前付きの Firebase アプリがデフォルトのアプリにフォールバックしてしまうことがあります。

```ts{1,7-8}
import { createApp, h } from 'vue-demi'
import { VueFire } from 'vuefire'
import App from './App.vue'
import { firebaseApp } from './firebase'

// Vue 2 では、provide された値はルートの子コンポーネントで利用できます。
const app = createApp({ render: () => h(App) })
VueFire(app, { firebaseApp })
app.mount('#app')
```

### Composition API %{#Composition-API}%

#### コレクション/リスト %{#Collections-Lists}%

[Cloud Firestore と Realtime Database](https://firebase.google.com/docs/database/rtdb-vs-firestore) のどちらかを選びます。VueFire はどちらにも対応しています。コードの上にあるボタンで例を切り替えられます。

- **Firestore** <FirestoreLogo height="24" style="display: inline; fill: currentColor;" /> — [データベースを作成](https://firebase.google.com/docs/firestore/quickstart)し、`todos` コレクションに、`text` という名前の文字列フィールドに値 `Buy milk` を持つドキュメントを追加します。
- **Realtime Database** <RtdbLogo width="24" style="display: inline; fill: currentColor;" /> — [データベースを作成](https://firebase.google.com/docs/database/web/start)し、その `databaseURL` を `src/firebase.js` に含めてから、`todos/first/text` に `Buy milk` を設定します。

アプリに `todos` の読み取り権限があることを確認してください。`src/App.vue` の内容を、使うデータベースに対応する例で置き換えます。

<FirebaseExample>

```vue
<script setup>
import { ref as dbRef } from 'firebase/database'
import { useDatabase, useDatabaseList } from 'vuefire'

const db = useDatabase()
const { data: todos, pending, error } = useDatabaseList(dbRef(db, 'todos'))
</script>

<template>
  <p v-if="error">
    Could not load todos. Check your connection and database read permissions.
  </p>
  <p v-else-if="pending">Loading todos…</p>
  <p v-else-if="!todos.length">No todos yet.</p>
  <ul v-else>
    <li v-for="todo in todos" :key="todo.id">{{ todo.text }}</li>
  </ul>
</template>
```

<!--@include: ../../../README.md#firestore-todos-->

</FirebaseExample>

アプリを実行すると、**Buy milk** が表示されるはずです。Firebase コンソールでテキストを **Buy oat milk** に変更し、ページを再読み込みしなくてもリストが更新されることを確認してください。

リストが空のままの場合は、[データソースと権限を確認](./troubleshooting.md)してください。次は [todo を書き込む](./writing-data.md)か、[リストを絞り込んで](./querying.md)みましょう。

どちらのコンポーザブルも読み取り専用の配列の ref を返します。VueFire が購読を管理し、コンポーネントのアンマウント時に監視を停止します。データの書き込みには Firebase SDK を使ってください。

- [Firestore のドキュメント](https://firebase.google.com/docs/firestore/manage-data/add-data)
- [Realtime Database のドキュメント](https://firebase.google.com/docs/database/web/read-and-write)

#### ドキュメント/オブジェクト %{#Documents-Objects}%

同様に、`useDocument()`/`useDatabaseObject()` コンポーザブルを使うと、リアクティブなドキュメント（Firestore）やオブジェクト（Realtime Database）を取得できます。

<FirebaseExample>

```vue
<script setup>
import { useDatabase, useDatabaseObject } from 'vuefire'
import { ref as dbRef } from 'firebase/database'

const settings = useDatabaseObject(dbRef(useDatabase(), 'settings/some_id'))
</script>
```

```vue
<script setup>
import { useDocument, useFirestore } from 'vuefire'
import { doc } from 'firebase/firestore'

const settings = useDocument(doc(useFirestore(), 'settings', 'some_id'))
</script>
```

</FirebaseExample>

`settings` ref は、ドキュメントやオブジェクトが変更されると更新されます。

データを変更したい場合は、Firebase の API（`setDoc()`、`updateDoc()`、`set()` など）を使ってデータを更新してください。

- [Firestore のドキュメント](https://firebase.google.com/docs/firestore/manage-data/add-data)
- [Realtime Database のドキュメント](https://firebase.google.com/docs/database/web/read-and-write)

### Options API %{#Options-API}%

<!-- stable -->
VueFire 3.3.0 で以下の Options API の例を使うには Vue 3.3 以降が必要です。Vue 2.7 または Vue 3.2 では、データのバインドに [Composition API](#Composition-API) を使ってください。
<!-- end -->

<!-- next -->
**VueFire 3.4（未リリース）**

以下の Options API の設定例では Vue 3 を使います。[Vue 2.7](./getting-started.md#Vue-2) では `vue-demi` から `createApp` をインポートし、データベースモジュールを `VueFire(app, options)` に渡してください。
<!-- end -->

[Options API](./options-api-realtime-data.md) を使いたい場合は、VueFire を登録するときに使うデータベース用のモジュールを追加します。

<FirebaseExample>

```js{2,9}
import { createApp } from 'vue'
import { VueFire, VueFireDatabaseOptionsAPI } from 'vuefire'
import { firebaseApp } from './firebase'
import App from './App.vue'

const app = createApp(App)
app.use(VueFire, {
  firebaseApp,
  modules: [VueFireDatabaseOptionsAPI()],
})
app.mount('#app')
```

```js{2,9}
import { createApp } from 'vue'
import { VueFire, VueFireFirestoreOptionsAPI } from 'vuefire'
import { firebaseApp } from './firebase'
import App from './App.vue'

const app = createApp(App)
app.use(VueFire, {
  firebaseApp,
  modules: [VueFireFirestoreOptionsAPI()],
})
app.mount('#app')
```

</FirebaseExample>

### どの API を使うべきですか？ %{#Which-API-should-I-use-}%

新しいプロジェクトには Composition API をおすすめします。TypeScript と相性がよく、VueFire の追加モジュールも必要ありません。[リアルタイムデータ](./realtime-data.md)に進んで、クエリをバインドし、データソースの変更に反応する方法を学びましょう。
