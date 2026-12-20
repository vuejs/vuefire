---
description: Options API を使って Vue コンポーネントで Firebase のバインディングを宣言したり、メソッドからソースをバインド・バインド解除したりします。
---

# Options API でのリアルタイムデータ %{#Options-API-Realtime-Data}%

Options API では、`firebase` または `firestore` に固定のソースを宣言するか、ソースが変わる場合はメソッドからバインドします。どちらの方法でも、アンマウントされるまでコンポーネントのデータが同期され続けます。変更の書き込みには [Firebase SDK](./writing-data.md) を使ってください。

## セットアップ %{#Setup}%

<!-- stable -->
VueFire 3.3.0 で以下の Options API の例を使うには Vue 3.3 以降が必要です。Vue 2.7 または Vue 3.2 では、データのバインドに [Composition API](./getting-started.md#Composition-API) を使ってください。
<!-- end -->

<!-- next -->
**VueFire 3.4（未リリース）**

以下の Options API の設定例では Vue 3 を使います。[Vue 2.7](./getting-started.md#Vue-2) では `vue-demi` から `createApp` をインポートし、データベースモジュールを `VueFire(app, options)` に渡してください。
<!-- end -->

使用するデータベースごとに、そのモジュールを [Vue プラグイン](./getting-started.md#Setup)に追加します。この Vue 3 の例では両方を有効にしています。

```js
import { createApp } from 'vue'
import { VueFire, VueFireDatabaseOptionsAPI, VueFireFirestoreOptionsAPI } from 'vuefire'
import { firebaseApp } from './firebase'
import App from './App.vue'

const app = createApp(App)
app.use(VueFire, {
  firebaseApp,
  modules: [VueFireDatabaseOptionsAPI(), VueFireFirestoreOptionsAPI()],
})
app.mount('#app')
```

これらのモジュールに渡したオプションは、Options API のバインディングに適用されます。Composition API と共有されるデフォルト値については、[グローバルオプション](./global-options.md)を参照してください。

## 宣言的なバインディング %{#Declarative-binding}%

`data()` で対応するプロパティを宣言します。リストは空の配列で、単一のレコードは `null` で初期化してください。

<FirebaseExample>

```vue
<script>
import { getDatabase, ref as dbRef } from 'firebase/database'
import { firebaseApp } from './firebase'

export default {
  data: () => ({ todos: [] }),
  firebase: {
    todos: dbRef(getDatabase(firebaseApp), 'todos'),
  },
}
</script>

<template>
  <p>{{ todos.length }} todos</p>
</template>
```

```vue
<script>
import { collection, getFirestore } from 'firebase/firestore'
import { firebaseApp } from './firebase'

export default {
  data: () => ({ todos: [] }),
  firestore: {
    todos: collection(getFirestore(firebaseApp), 'todos'),
  },
}
</script>

<template>
  <p>{{ todos.length }} todos</p>
</template>
```

</FirebaseExample>

## プログラムによるバインディング %{#Programmatic-binding}%

ID が変わる場合は、prop を監視して新しいソースにバインドします。bind メソッドは、最初の読み取りの Promise を返します。同じプロパティを再バインドすると、古い購読は解除されます。

<FirebaseExample>

```js
import { getDatabase, ref as dbRef } from 'firebase/database'
import { firebaseApp } from './firebase'

export default {
  props: { id: { type: String, required: true } },
  data: () => ({ todo: null }),
  watch: {
    id: {
      immediate: true,
      handler(id) {
        const source = dbRef(getDatabase(firebaseApp), 'todos/' + id)
        return this.$databaseBind('todo', source)
      },
    },
  },
}
```

```js
import { doc, getFirestore } from 'firebase/firestore'
import { firebaseApp } from './firebase'

export default {
  props: { id: { type: String, required: true } },
  data: () => ({ todo: null }),
  watch: {
    id: {
      immediate: true,
      handler(id) {
        const source = doc(getFirestore(firebaseApp), 'todos', id)
        return this.$firestoreBind('todo', source)
      },
    },
  },
}
```

</FirebaseExample>

## バインド解除 / 変更の購読解除 %{#Unbinding-Unsubscribing-to-changes}%

VueFire は、コンポーネントでバインドされた参照を必要に応じて自動的にバインド解除しますが、ドキュメントやコレクションの更新の表示をやめたい場合や、ユーザーがログアウトして権限がなくなった場合など、自分でバインド解除したいこともあるでしょう。

<FirebaseExample>

```js
// Database の更新の購読を解除する
this.$databaseUnbind('user')
this.$databaseUnbind('documents')
```

```js
// Firestore の更新の購読を解除する
this.$firestoreUnbind('user')
this.$firestoreUnbind('documents')
```

</FirebaseExample>

以下の呼び出しはそれぞれ別の選択肢です。最初の呼び出しでバインディングが解除されるので、次を試す前にプロパティを再度バインドしてください。

デフォルトでは、VueFire はバインドされたプロパティを**リセットしません**が、`$databaseUnbind()` または `$firestoreUnbind()` に第 2 引数を渡すことでこの挙動をカスタマイズできます。

<FirebaseExample>

```js
// デフォルトの挙動: バインド解除後もプロパティを変更しない
this.$databaseUnbind('user')
// 次と同じ
this.$databaseUnbind('user', false)
// その後も this.user は値を保持する。例: { name: 'Eduardo' }

// 第 2 引数を `true` にすると、プロパティは標準の値にリセットされる
// プリミティブやオブジェクトとしてバインドされた参照では、標準の値は `null`
this.$databaseUnbind('user', true)
// その後、this.user === null になる。

// 配列としてバインドされた参照では、標準の値は空の配列
this.$databaseUnbind('documents', true)
// this.documents === []

// `true` の代わりに関数を使うと、リセット後の値を指定できる
this.$databaseUnbind('user', () => ({ name: 'unregistered' }))
// this.user === { name: 'unregistered' }

```

```js
// デフォルトでは、プロパティは現在の値を保持する。
this.$firestoreUnbind('user')
this.$firestoreUnbind('user', false)
// this.user === { name: 'Eduardo' }

// true を渡すと、ドキュメントは null にリセットされる。
this.$firestoreUnbind('user', true)
// this.user === null

// 関数の構文を使って値をカスタマイズする
this.$firestoreUnbind('user', () => ({ name: 'unregistered' }))
// this.user === { name: 'unregistered' }

// true を渡すと、コレクションは空の配列にリセットされる。
this.$firestoreUnbind('documents', true)
// this.documents === []
```

</FirebaseExample>

_バインド_ 時に `reset` オプションを使って、この挙動をカスタマイズすることもできます。

<FirebaseExample>

```js
// reset に真偽値を使う
await this.$databaseBind('user', userRef)
this.$databaseBind('user', otherUserRef, { reset: true })
// ユーザーが初めて取得されるまでの間は、次のようになる
// this.user === null
```

```js
// reset に真偽値を使う
await this.$firestoreBind('user', userRef)
this.$firestoreBind('user', otherUserRef, { reset: true })
// ユーザーが初めて取得されるまでの間は、次のようになる
// this.user === null
```

</FirebaseExample>

Options API モジュールを追加するときに、この挙動をグローバルに変更することもできます。

<FirebaseExample>

```ts
VueFireDatabaseOptionsAPI({
  reset: true,
})
```

```ts
VueFireFirestoreOptionsAPI({
  reset: true,
})
```

</FirebaseExample>
