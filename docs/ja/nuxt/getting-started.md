---
description: nuxt-vuefire をインストールして Firebase を設定し、Nuxt のページで Firestore または Realtime Database の todo リストをリアルタイムに表示します。
---

# Nuxt ではじめる %{#Getting-Started-with-Nuxt}%

Nuxt モジュールは Firebase を初期化し、VueFire を登録し、VueFire のコンポーザブルを自動インポートします。Nuxt を使わずに Vue を使う場合は、[Vue のセットアップガイド](/ja/guide/getting-started.md)に従ってください。

Firebase を初めて使いますか？ デモプロジェクトで[エミュレーターを試して](./emulators.md)みてください。既存のアプリを更新する場合は、[1.2 へのアップグレードのチェックリスト](./upgrading.md)に従ってください。

## インストール %{#Installation}%

**Nuxt 3.6.2 以降**（Nuxt 4 を含む）を使用してください。

<!-- stable -->
公開済みの `nuxt-vuefire@1.2.0` が宣言する最低バージョンは Nuxt 3.1.0 なので、使用中の Nuxt のバージョンを直接確認してください。
<!-- end -->

**Node.js 22 以降**をインストールし、使用する Nuxt のバージョンが要求する Node.js のバージョンも確認してください。

Nuxt がインストール済みモジュールの宣言する最低バージョンを下回ると、VueFire は無効になり、「Module `vuefire` is disabled」と表示されます。その場合、`import { useCurrentUser } from '#imports'` などの明示的なインポートでビルドに失敗することがあります。

<!-- stable -->
Nuxt プロジェクトに、モジュールと一緒に VueFire と Firebase JS SDK をインストールします。

::: code-group

```sh [pnpm]
pnpm add firebase vuefire nuxt-vuefire
```

```sh [yarn]
yarn add firebase vuefire nuxt-vuefire
```

```sh [npm]
npm install firebase vuefire nuxt-vuefire
```

:::
<!-- end -->

<!-- next -->
**Nuxt VueFire 1.3（未リリース）** を試すには、まず [VueFire のアーカイブを作成](../guide/getting-started.md#Installation)し、同じリポジトリで Nuxt モジュールをビルドします。

```sh
pnpm -C packages/nuxt run build
pnpm -C packages/nuxt pack
```

Nuxt プロジェクトで、以下の 2 つのパスを生成したアーカイブのパスに置き換えてください。

```sh
npm install firebase ./vuefire.tgz ./nuxt-vuefire.tgz
```
<!-- end -->

[サーバーサイドレンダリング](./ssr.md)（デフォルトで有効）を使う場合は、Admin SDK とそのピア依存関係もインストールします。`ssr: false` を設定している場合、この手順は不要です。

::: code-group

```sh [pnpm]
pnpm install firebase-admin firebase-functions @firebase/app-types
```

```sh [yarn]
yarn add firebase-admin firebase-functions @firebase/app-types
```

```sh [npm]
npm install firebase-admin firebase-functions @firebase/app-types
```

:::

Nuxt VueFire には VueFire 3.3 以降が必要です。`firebase` は `^9.0.0 || ^10.0.0 || ^11.1.0 || ^12.0.0 || ^13.0.0`、`firebase-admin` は `^11.3.0 || ^12.2.0 || ^13.0.1 || ^14.0.0` に対応しています。

## 設定 %{#Configuration}%

[Firebase にウェブアプリを登録](https://firebase.google.com/docs/web/setup#register-app)します。`nuxt.config.ts` の `modules` に `nuxt-vuefire` を追加し、`vuefire.config` の例の値をウェブアプリの設定に置き換えてください。Admin SDK の認証情報は、この公開される設定に含めないでください。

```ts
export default defineNuxtConfig({
  modules: ['nuxt-vuefire'],
  vuefire: {
    config: {
      apiKey: '...',
      authDomain: '...',
      projectId: '...',
      appId: '...',
    },
  },
})
```

### Firestore のコレクションを監視する %{#Listen-to-a-Firestore-collection}%

[Firestore データベースを作成](https://firebase.google.com/docs/firestore/quickstart)し、`todos` コレクションにドキュメントを追加します。その `text` フィールドに文字列 `Buy milk` を設定してください。アプリにコレクションの読み取り権限があることを確認します。

新しい Nuxt アプリでは、`app/app.vue`（Nuxt 3 では `app.vue`）のウェルカム画面を次のコンポーネントに置き換えます。

<!--@include: ../../../README.md#firestore-todos-->

`npm run dev` を実行してアプリを開きます。Firebase コンソールで **Buy milk** を **Buy oat milk** に変更してください。ページを再読み込みしなくてもリストが更新されるはずです。

### 代わりに Realtime Database を使う %{#Use-Realtime-Database-instead}%

`vuefire.config` に `databaseURL` を追加し、[Realtime Database の例](./realtime-data.md#Read-a-Realtime-Database-list)に従ってください。同じアプリで両方のデータベースを使うこともできます。

## サーバーの機能 %{#Server-features}%

### Admin SDK の設定 %{#Configuring-the-Admin-SDK}%

SSR でユーザーを識別するには、Admin SDK の認証情報を設定するか、[エミュレーター](./emulators.md)を起動します。

<!-- stable -->
`nuxt-vuefire@1.2.0` で SSR と `auth` の両方を有効にする場合は、必ず認証情報かエミュレーターを用意してください。
<!-- end -->

<!-- next -->
`nuxt-vuefire` 1.3（未リリース）では、どちらもない場合は匿名でレンダリングし、ブラウザーでサインインできます。
<!-- end -->

Firebase App Hosting では、`vuefire.useRole` を `true` に設定すると、ランタイムのサービスアカウントでサーバープラグインが有効になります。アプリケーションのデフォルト認証情報を使うには、`GOOGLE_APPLICATION_CREDENTIALS` を設定しないでおきます。このオプションはアカウントに権限を付与するものではありません。

```ts
export default defineNuxtConfig({
  vuefire: {
    useRole: true,
    auth: { enabled: true, sessionCookie: true },
    // Firebase の設定はここに残しておく
  },
})
```

ローカル開発では、[エミュレーターを実行する](./emulators.md)か、[サーバーの認証情報を指定](./environment-variables.md#Admin-SDK)してください。認証情報は、公開されるウェブアプリの設定に含めないでください。

### その他の設定 %{#Additional-configuration}%

サインインを追跡するには [Auth](./auth.md) を、リクエストを証明するには [App Check](./app-check.md) を有効にします。どの設定がブラウザーに適用され、どの設定にサーバーが必要かは、[設定リファレンス](./configuration.md)で説明しています。

## 自動インポート %{#Auto-imports}%

Nuxt は `useFirestore()` と `useCollection()` を自動インポートするので、上の例では `vuefire` からのインポートを省略できます。`firebase/firestore` からの `collection` のインポートは残してください。

Nuxt のリクエストを考慮したユーザーヘルパーを含む、[すべての自動インポート](./configuration.md#Auto-imports)を参照してください。

## 次のステップ %{#Next-steps}%

- [todo を絞り込んで追加する](./realtime-data.md)か、[ファイルをアップロード](./storage.md)します。
- [アカウントページを保護し](./auth.md#Protect-a-route)、[サーバーでレンダリング](./ssr.md)します。
- [デプロイを準備し](./deployment.md)、[環境変数を確認](./environment-variables.md)します。

完全な例については、[Spark プランのスターター](https://github.com/posva/nuxt--vuefire-example-spark-plan)または [Blaze プランのスターター](https://github.com/posva/nuxt--vuefire-example-blaze-plan)を試してください。
