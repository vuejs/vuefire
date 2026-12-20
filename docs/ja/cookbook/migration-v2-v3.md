---
description: VueFire 2 のバインディングを VueFire 3 に移行し、既存の Vue コンポーネントをモジュール形式の Firebase SDK に合わせて更新します。
---

# VueFire v3 へのアップグレード %{#Upgrading-to-VueFire-v3}%

VueFire 3 はモジュール形式の Firebase SDK を使います。Vue 2.7 では [`vue-demi` を直接依存関係に追加](../guide/getting-started.md#Vue-2)し、アプリに VueFire を登録します。Firebase アプリをインジェクションで受け取れるように、子コンポーネントでデータをバインドしてください。

```ts
import { createApp, h } from 'vue-demi'
import { VueFire } from 'vuefire'
import App from './App.vue'
import { firebaseApp } from './firebase'

const app = createApp({ render: () => h(App) })
VueFire(app, { firebaseApp })
app.mount('#app')
```

<!-- stable -->
VueFire 3.3.0 で以下の Options API の例を使うには Vue 3.3 以降が必要です。Vue 2.7 または Vue 3.2 では、データのバインドに [Composition API](../guide/getting-started.md#Composition-API) を使ってください。
<!-- end -->

<!-- next -->
**VueFire 3.4（未リリース）**

以下の Options API の設定例では Vue 3 を使います。[Vue 2.7](../guide/getting-started.md#Vue-2) では `vue-demi` から `createApp` をインポートし、データベースモジュールを `VueFire(app, options)` に渡してください。
<!-- end -->

したがって、VueFire v3 にアップグレードするための要件は次のとおりです。

- Vue 2.7 または Vue 3.2 以降
- Firebase SDK v9 以降を使う

## 一般的な推奨事項 %{#General-recommendations}%

VueFire 3 では、Options API よりも柔軟で強力な Composition API が導入されました。ただし、既存の Options API は v2 の既存バージョンにできるだけ近い形で維持されています。内部的には、Composition API のラッパーとして実装されています。

VueFire 3 への移行時に、`$rtdbBind()` と `$rtdbUnbind()` をそれぞれ `$databaseBind()` と `$databaseUnbind()` に置き換えてください。

## 非推奨 %{#Deprecations}%

`firestorePlugin` と `rtdbPlugin` は非推奨となり、代わりに _モジュール_ を使うようになりました。これらは引き続き利用できますが、次のメジャーバージョンで削除されます。代わりに `VueFire`、`VueFireFirestoreOptionsAPI`、`VueFireDatabaseOptionsAPI` を使ってください。

```ts
import { createApp } from 'vue'
import {
  VueFire,
  VueFireFirestoreOptionsAPI,
  VueFireDatabaseOptionsAPI,
} from 'vuefire'
import { firebaseApp } from './firebase'

const app = createApp({})
app.use(VueFire, {
  firebaseApp,
  modules: [
    VueFireFirestoreOptionsAPI(),
    VueFireDatabaseOptionsAPI(),
  ],
})
```

## 破壊的変更 %{#Breaking-changes}%

### Firestore の `serialize` オプションの削除 %{#Removal-of-serialize-option-for-Firestore}%

Firestore は、`serialize` オプションに相当するネイティブの機能として [Firestore のデータコンバーター](https://firebase.google.com/docs/firestore/query-data/get-data#custom_objects)をサポートしています。これを使うと、データをクラスのインスタンスに変換できます。これは、VueFire で Firestore を使い、**型安全にする**ための推奨される方法です。

**Options API** のバインディングでは、`serialize` の代わりに `VueFireFirestoreOptionsAPI()` の `converter` オプションを使います。Composition API と Options API の両方に共通のデフォルト値を設定するには、[`globalFirestoreOptions.converter`](../guide/global-options.md) を使ってください。

```ts
import { createApp } from 'vue'
import {
  VueFire,
  VueFireFirestoreOptionsAPI,
  firestoreDefaultConverter,
} from 'vuefire'
import { firebaseApp } from './firebase'

const app = createApp({})
app.use(VueFire, {
  firebaseApp,
  modules: [
    VueFireFirestoreOptionsAPI({
      converter: {
        toFirestore: firestoreDefaultConverter.toFirestore,
        fromFirestore(snapshot, options) {
          const data = firestoreDefaultConverter.fromFirestore(snapshot, options)
          if (data) data.label = data.text ?? snapshot.id
          return data
        },
      },
    }),
  ],
})
```

前身の `serialize` と同様に、デフォルトのコンバーターはデータに `id` プロパティを追加します。カスタムコンバーターはこれを置き換えるため、`id` を残すには `firestoreDefaultConverter` をインポートして再利用してください。

`$bind()` を呼び出すときにローカルで使っていた場合は、データソースの `.withConverter()` メソッドを使うようにしてください。デフォルトのコンバーターを再利用して拡張できます。

```ts
import { collection, type FirestoreDataConverter } from 'firebase/firestore'
import { firestoreDefaultConverter } from 'vuefire'

class User {
  readonly id!: string
  name: string

  constructor(id: string, name: string) {
    Object.defineProperty(this, 'id', { value: id, enumerable: false })
    this.name = name
  }
}

const userConverter: FirestoreDataConverter<User> = {
  toFirestore: ({ id, ...fields }) => fields,
  fromFirestore(snapshot, options) {
    const data = firestoreDefaultConverter.fromFirestore(snapshot, options)
    return new User(snapshot.id, data?.name ?? '')
  },
}

const usersRef = collection(db, 'users').withConverter(userConverter)
```

### `$bind` から `$firestoreBind` への名前変更 %{#Rename-bind-to-firestoreBind}%

`$bind` メソッドは、他のライブラリとの衝突を避けるため、`$firestoreBind` という名前になりました。同様に、`$unbind` は `$firestoreUnbind` という名前になりました。

### `$rtdbBind` から `$databaseBind` への名前変更 %{#Rename-rtdbBind-to-databaseBind}%

`$rtdbBind` メソッドは、Firebase SDK と一貫した命名にするため、`$databaseBind` という名前になりました。同様に、`$rtdbUnbind` は `$databaseUnbind` という名前になりました。

### `reset` と `wait` のデフォルトの変更 %{#Default-changes-to-reset-and-wait}%

`reset` のデフォルト値は `false` に、`wait` のデフォルト値は `true` になりました。これにより、Firebase から初めてデータを取得している間もビューに影響を与えずに、新しい _ドキュメント_ や _コレクション_ を読み込みやすくなるため、改善と捉えてよいでしょう。以前の挙動にしたい場合は、これらの設定をグローバルに指定できます。

```ts
app.use(VueFire, {
  firebaseApp,
  modules: [
    VueFireFirestoreOptionsAPI({
      // vuefire v2 と同じ挙動
      reset: true,
      wait: false,
    }),
    VueFireDatabaseOptionsAPI({
      // vuefire v2 と同じ挙動
      reset: true,
      wait: false,
    }),
  ]
})
```

## Vuexfire %{#Vuexfire}%

::: tip ヒント
[Pinia](https://pinia.vuejs.org/) を使っている場合は、代わりに [Pinia のガイド](./subscriptions-external.md#Pinia)を確認してください。
:::

VueFire 3 の時点で、Vuexfire にはそのまま置き換えられるものがありません。これは、Pinia が Vue の新しい事実上の標準ストアになったためです。

VueFire を Vuex で使う方法については、[こちらのガイド](./vuex.md)を参照してください。
