---
description: Nuxt のサーバーレンダリング中に Firebase のデータを読み込み、クエリにキーを割り当て、サインイン中のユーザー向けにバインディングをハイドレーションします。
---

# Nuxt でのサーバーサイドレンダリング %{#Server-side-rendering-in-Nuxt}%

最初の HTML レスポンスに Firebase のデータを含める必要がある場合は、サーバーサイドレンダリング (SSR) を使います。Nuxt VueFire は Vue アプリごとに VueFire プラグインを登録し、初期データをブラウザーに転送します。サーバーレンダリングとリアルタイムの更新には、同じコンポーネントを使えます。

## どこで何が実行されるか %{#What-runs-where}%

1. セットアップ中に、`useDocument()` や `useCollection()` が初回の読み取りを登録します。Vue はレンダリングの前に、コンポーネントのプリフェッチフックを待ちます。
2. Nuxt VueFire は、現在のリクエストのペイロードに初期状態を格納します。リクエスト間で Firebase アプリを共有していても、状態と保留中の読み取りはその Vue アプリに属します。
3. ブラウザーはペイロードからコンポーネントをハイドレーションし、更新を監視します。ページを離れると、VueFire はコンポーネントのリスナーを停止します。

Nuxt VueFire 1.3 と VueFire 3.4 を利用し、サーバーが `AsyncLocalStorage` をネイティブにサポートしている場合、Nuxt のミドルウェアやプラグインで `await` の後も `useFirestore()` は現在のリクエストの Firebase アプリを使います。自動インポートされる `useFirebaseApp()` には Nuxt のコンテキストが必要ですが、`await` の後に失われることがあります。Firebase SDK を直接呼び出す場合は、最初の `await` の前に `const app = useFirebaseApp()` でアプリを取得し、`getFirestore(app)` に渡してください。デフォルトアプリはゲストセッションのものである可能性があります。

Nuxt のリッチな JSON ペイロードは有効のままにしておいてください。VueFire はそれを使って、ブラウザーで Firestore の型を復元します。ページの再読み込み後に `Timestamp` の `toDate()` や `toMillis()` メソッドが失われる場合は、[Nuxt のバージョン](./getting-started.md#Installation)を確認し、`experimental.renderJsonPayloads: false` の設定があれば削除してください。

これらのコンポーネントのバインディングでは、`useSSRInitialState()` や `usePendingPromises()` を呼び出す必要はありません。ユーザー固有の ref は、setup の中か、setup から呼び出すコンポーザブルの中に置いてください。モジュールレベルの ref は、リクエストよりも長く残る可能性があります。

## SSR キーを選ぶ %{#Choose-an-SSR-key}%

VueFire はドキュメントのパスからキーを推測できます。フィルターの異なるクエリが、同じパスを共有することがあります。クエリを使う場合や同じソースを 2 回バインドする場合は、各バインディングに安定した一意の `ssrKey` を指定してください。サーバーとブラウザーでは同じキーを使います。

```vue
<script setup>
import { collection, query, where } from 'firebase/firestore'

const todos = collection(useFirestore(), 'todos')
const open = useCollection(query(todos, where('done', '==', false)), {
  ssrKey: 'todos-open',
})
const completed = useCollection(query(todos, where('done', '==', true)), {
  ssrKey: 'todos-completed',
})
</script>

<template>
  <p>{{ open.length }} open, {{ completed.length }} completed</p>
</template>
```

[todo のデータ](./realtime-data.md#Filter-a-Firestore-collection)で試してみてください。ページのソースを表示して、初期の件数を確認します。次に、ドキュメントの `done` フィールドを変更し、ブラウザーで件数が更新されることを確認してください。

## ブラウザー専用のデータ %{#Browser-only-data}%

サーバーがユーザーのデータを読み取れない場合は、バインディングを子コンポーネントに移し、その子を [`<ClientOnly>`](https://nuxt.com/docs/4.x/api/components/client-only) の中でレンダリングします。テンプレートだけを `<ClientOnly>` の中に置いても、親コンポーネントの setup はサーバー上で実行されます。

```vue
<template>
  <ClientOnly>
    <PrivateTodos />
    <template #fallback>Loading your todos…</template>
  </ClientOnly>
</template>
```

クライアントのみのアプリにするには、`nuxt.config.ts` のトップレベルで `ssr: false` を設定します。静的ルートとハイブリッドルートについては、[デプロイのオプション](./deployment.md)を参照してください。

## サインインが必要なページ %{#Signed-in-pages}%

ブラウザーの永続化だけでは、最初の HTTP リクエストで訪問者を識別できません。非公開のページをサーバーでレンダリングするには、[セッション Cookie](./auth.md#Session-Cookie) と Admin SDK を設定してください。検証済みのセッションがあれば、サーバーはそのユーザーとしてサインインできます。ウェブ SDK には、引き続きそのユーザーに対する Firebase セキュリティルールが適用されます。

Nuxt VueFire は、サインイン中のユーザー向けにレンダリングしたページに `Cache-Control: private, no-store` を送信します。パーソナライズされたルートでは、プリレンダリングやキャッシュしたレスポンスの共有を避けてください。レンダリングしたものやペイロードにシリアライズしたものは、すべてブラウザーから参照できます。

再読み込み後にデータが欠けている場合は、[セッションのレスポンス](./auth.md#Check-the-session-endpoint)、読み取り権限、SSR キーを比較してください。コンポーネントのセットアップ外でのバインディングについては、[コアの SSR ガイド](/ja/guide/ssr.md)を参照してください。
