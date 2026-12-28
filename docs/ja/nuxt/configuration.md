---
description: nuxt.config.ts で Nuxt VueFire モジュールを設定し、アプリで有効にする Firebase の機能を選びます。
---

# モジュールの設定 %{#Module-configuration}%

`nuxt-vuefire` は `nuxt.config.ts` で 1 回だけ登録します。Firebase ウェブアプリの設定を `vuefire.config` に置き、使いたい機能をその横に並べます。プロジェクトを新しく始める場合は、[先にパッケージをインストール](./getting-started.md#Installation)してください。

```ts
export default defineNuxtConfig({
  modules: ['nuxt-vuefire'],
  vuefire: {
    config: {
      apiKey: '...',
      authDomain: '...',
      projectId: '...',
      appId: '...',
      databaseURL: '...',
      storageBucket: '...',
    },
    auth: true,
  },
})
```

値は Firebase ウェブアプリからコピーします。それらのサービスを使わない場合は、`databaseURL` と `storageBucket` を省略してください。モジュールは `config` をブラウザーから利用できるようにします。サービスアカウントの認証情報はサーバー上に置いてください。

## 必要な機能を選ぶ %{#Choose-the-features-you-need}%

| オプション | 使う場面 |
| --- | --- |
| `config` | 必須です。モジュールはこのオブジェクトを `initializeApp()` に渡します。 |
| `auth` | `true` で[認証](./auth.md)を有効にします（デフォルトは `false`）。認証付きの SSR には Admin の認証情報またはエミュレーターが必要です。 |
| `auth.sessionCookie` | Auth のオプションオブジェクトで[サインイン状態での SSR](./auth.md#Session-Cookie) を有効にします。デフォルトでは無効です。 |
| `appCheck` | App Check を初期化するには、[プロバイダーとサイトキー](./app-check.md)を設定します。 |
| `emulators` | 開発中に[実行中のエミュレーターを検出](./emulators.md)します。無効にするには `false` を設定します。 |
| `useRole` | [ランタイムのサービスアカウント](./environment-variables.md#Admin-SDK)でサーバープラグインを有効にします。デフォルトは `false` です。 |
| `admin.options` | `projectId` などのサーバー専用の初期化オプションを Admin SDK に渡します。認証情報は別途設定してください。 |

完全なシグネチャについては、[モジュールオプションの型](/api/nuxt-vuefire/interfaces/VueFireNuxtModuleOptions.md)を参照してください。モジュールのオプションを変更したら、Nuxt を再起動してください。

### Firestore データベースの選択 %{#Choose-a-Firestore-database}%

Nuxt VueFire 1.3 では、`useFirestore()` は `(default)` データベースを返します。名前付きデータベースを使うには、`firebase@9.23.0` 以降で `firebase/firestore` から `getFirestore` をインポートし、`getFirestore(useFirebaseApp(), 'archive')` を呼び出します。エミュレーターを使う場合は、読み書きする前にこのインスタンスを接続してください。

<!-- next -->
`main`（未リリース、Nuxt VueFire 1.4 と VueFire 3.5 で提供予定）では、`nuxt.config.ts` の `vuefire.firestore.databaseId` で、サーバーとブラウザの両方で使うデータベースに `archive` を指定できます。

```ts
export default defineNuxtConfig({
  modules: ['nuxt-vuefire'],
  vuefire: {
    config: { apiKey: '...', projectId: '...', appId: '...' },
    firestore: { databaseId: 'archive' },
  },
})
```

コンポーネントのセットアップ内で `useFirestore()` を呼び出すと、Nuxt の自動インポートでも `vuefire` からの直接インポートでも `archive` が返ります。呼び出しごとに別のデータベースを選ぶには `databaseId` を渡します。

```ts
const archive = useFirestore()
const reports = useFirestore({ databaseId: 'reports' })
const primary = useFirestore({ databaseId: '(default)' })
```

この設定は Nuxt VueFire が初期化した Firebase アプリにのみ適用されます。`useFirestore('shop')` は引き続き `shop` という名前のアプリを選択します。Firebase SDK を直接呼び出す場合のデフォルトは変わりません。

サーバー側の `app:rendered` フックでは、`state.f` に `archive` と `(default)` のキーが含まれます。同じキーが両方にある場合は `archive` の値が返ります。`delete state.f.profile` は両方のキャッシュからキーを削除します。

両方のキャッシュに `profile` がある場合、`delete state.f.profile.secret` で変更されるのは `archive` のオブジェクトだけです。ネストしたフィールドは `state.databases` 内の該当するキャッシュごとに削除してください。サーバー側の `state.f` は `Object.defineProperty` と `Object.freeze` をサポートしていません。

登録済みのストアで `delete state.f` を実行すると、`reports` を含む VueFire のすべての Firestore キャッシュが `payload.vuefire` から削除されます。アプリが `useState` などに保存したコピーは、別途フィルタリングしてください。単なるコピーから `f` を削除しても、この効果はありません。ストアを置き換える場合は、まず `nuxtApp.payload.vuefire = useSSRInitialState(replacement, firebaseApp, nuxtApp.vueApp)` で登録し、次に `nuxtApp.payload.vuefire.f` を削除してください。

特定のデータベースだけを対象にするには、`state.databases` 内の該当するキャッシュを編集します。すべてのキャッシュからキーを削除するには、次のサーバープラグインを使用します。

```js
export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.hook('app:rendered', () => {
    const state = nuxtApp.payload.vuefire
    const caches = state.databases ? Object.values(state.databases) : [state.f]
    for (const cache of caches) delete cache.profile
  })
})
```

`databaseId` を設定し、[Firestore エミュレーター](./emulators.md)を有効にすると、Nuxt は起動時に `(default)` を接続します。`archive` を含む名前付きデータベースは、それぞれ `useFirestore()` で初めて選択したときに接続されます。先に `getFirestore(app, 'archive')` を使う場合は、読み書きする前に、そのインスタンスに対して `connectFirestoreEmulator()` を呼び出してください。他の Firebase アプリは手動で接続してください。
<!-- end -->

### Nuxt ペイロードの Firestore 値 %{#Firestore-payloads}%

**`nuxt-vuefire` 1.3 以降**、Auth のみを使用するアプリでは、`vuefire` に `firestorePayload: false` を設定すると、Firestore ペイロードのハンドラーが Firestore をクライアントバンドルに取り込むのを防げます。

Nuxt のペイロードに `Timestamp`、`GeoPoint`、`Bytes` などの Firestore の値が含まれる可能性がある場合は、サーバーでのみ生成する値でもデフォルトの `true` を維持してください。列挙不可のドキュメント ID はどちらの設定でも保持されます。他のインポートによって Firestore がバンドルに含まれる場合があります。

## 自動インポート %{#Auto-imports}%

自動インポートが有効な Nuxt アプリでは、これらの関数をコンポーネントのセットアップ内で直接使えます。`collection`、`doc`、`signOut` などの Firebase SDK の関数は、それぞれの Firebase パッケージからインポートしてください。

| サービス | 利用できる関数 |
| --- | --- |
| Firebase アプリ | `useFirebaseApp()` |
| Firestore | `useFirestore()`、`useCollection()`、`useDocument()`、`useCollectionMap()`（未リリース、Nuxt VueFire 1.4 と VueFire 3.5 で提供予定） |
| Realtime Database | `useDatabase()`、`useDatabaseList()`、`useDatabaseObject()` |
| Cloud Storage | `useFirebaseStorage()`、`useStorageFile()`、`useStorageFileUrl()`、`useStorageFileMetadata()` |
| Authentication（有効な場合） | `useFirebaseAuth()`、`useCurrentUser()`、`getCurrentUser()` |

<!-- next -->

`main`（未リリース、VueFire 3.5 で提供予定）では、`useStorageList()` も利用できます。

<!-- end -->

明示的にインポートする場合、Nuxt のラッパーは `#imports` から使います。ユーザーヘルパーは現在の Nuxt アプリを使って、SSR 中に正しいリクエストを特定します。

```vue
<script setup>
import { useFirebaseApp } from '#imports'

const projectId = useFirebaseApp().options.projectId
</script>

<template>
  <p>Connected to {{ projectId }}</p>
</template>
```

## 別の Firebase サービスを追加する %{#Add-another-Firebase-service}%

`useFirebaseApp()` が返す初期化済みのアプリを使います。ブラウザー専用の SDK については、[Analytics 用のクライアントプラグイン](/ja/guide/other-firebase-services.md#Nuxt)を作成してください。`initializeApp()` や `app.use(VueFire)` を 2 回目に呼び出す必要はありません。
