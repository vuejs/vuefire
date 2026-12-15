---
description: Nuxt アプリのデプロイ先として静的ホスティングとサーバーのどちらかを選び、デプロイ環境で Firebase にアクセスできるように設定します。
---

# Nuxt アプリをデプロイする %{#Deploy-a-Nuxt-app}%

各ページがいつ Firebase のデータを必要とするかに基づいて、デプロイの方法を選びます。静的ホスティングは、公開ページとブラウザー側からの Firebase へのアクセスに対応しています。パーソナライズされたサーバーレンダリングと `/api/__session` には、実行中の Nuxt サーバーが必要です。

| 必要なもの | 始める場所 |
| --- | --- |
| ビルド時に生成される公開ページ | [静的ホスティング](#Static-hosting) |
| ブラウザーで Firebase を読み取るシングルページアプリ | [クライアントのみのデプロイ](#Client-only-app) |
| 訪問者ごとに異なる初期レスポンス | [サーバーへのデプロイ](#Server-deployment) |
| 1 つのアプリ内の公開ページと非公開ページ | [ルートルール](#Route-Rules) |

<a id="Spark-plan"></a>

## 静的ホスティング %{#Static-hosting}%

アプリを生成し、ホスティングプロバイダーの公開先を `.output/public` に向けます。

```sh
npx nuxt generate
```

プリレンダリングされたページには、ビルド時に利用可能だったデータが含まれます。プリレンダリングは公開コンテンツに限定してください。ブラウザーがページをハイドレーションした後は、VueFire がその後の変更を監視できます。

[Firebase Hosting](https://firebase.google.com/docs/hosting/quickstart) では、`firebase.json` で公開ディレクトリを設定します。公開する前に、選択されているプロジェクトとサイトを確認してください。Hosting だけをデプロイするには、`firebase deploy --only hosting` を使います。[Spark プランの例](https://github.com/posva/nuxt--vuefire-example-spark-plan)を参照してください。

### クライアントのみのアプリ %{#Client-only-app}%

`nuxt.config.ts` で `ssr: false` を設定し、`npx nuxt generate` を実行します。ネストされた URL に直接アクセスしても動作するように、クライアントサイドのルートに対して `index.html` を返すようホストを設定してください。純粋な静的ホストでは、セッション Cookie を使わずにブラウザーの Auth を使います。

<a id="Blaze-plan"></a>

## サーバーへのデプロイ %{#Server-deployment}%

[Node サーバー](https://nuxt.com/docs/4.x/getting-started/deployment)では、Node.js 22 以降を使ってください。ビルドの前に[環境](./environment-variables.md)を設定します。デフォルトの Node プリセットでは、結果をローカルでプレビューできます。

```sh
npm run build
node .output/server/index.mjs
```

**Firebase App Hosting** では、[Nuxt の Firebase デプロイガイド](https://nuxt.com/deploy/firebase)に従ってください。ランタイムのサービスアカウントを使うサーバープラグインについては、`vuefire.useRole: true` を設定し、アカウントの権限を確認します。デプロイ先のオリジンで[セッションの作成](./auth.md#Check-the-session-endpoint)をテストしてください。

### Firebase Hosting と Cloud Functions %{#Firebase-Hosting-with-Cloud-Functions}%

Cloud Functions でサーバーをホストする場合は、Firebase の Nitro プリセットを使い、関数への Hosting のリライトを設定します。出力パス、リージョン、ランタイムについては、[Nuxt のプリセットの手順](https://nuxt.com/deploy/firebase)に従ってください。[Blaze プランの例](https://github.com/posva/nuxt--vuefire-example-blaze-plan)を参照してください。

```sh
npx nuxt build --preset=firebase
```

### カスタムの Nitro プリセット %{#Custom-Nitro-Preset}%

プロジェクトで独自のエントリーポイントを用意している場合は、`--preset=firebase` を渡す代わりに、`nitro.preset` でそのプリセットを選択します。エクスポートされる関数名が Hosting のリライトと一致していることを確認してください。デプロイする前に、そのプリセットでビルドしてテストします。

## ルートルール %{#Route-Rules}%

公開ページをプリレンダリングするのは、すべての訪問者に同じ初期コンテンツを表示すべき場合だけにしてください。パーソナライズされたルートは、セッションの検証とともにサーバーに残すか、ブラウザーでレンダリングします。

```ts
export default defineNuxtConfig({
  routeRules: {
    '/about': { prerender: true },
    '/dashboard/**': { ssr: false },
  },
})
```

## リリースを検証する %{#Verify-a-release}%

- 公開 URL を直接開き、最初のレスポンスに期待どおりのコンテンツが含まれていることを確認します。
- サインインして、保護されたルートを再読み込みします。認証済みのレスポンスに `Cache-Control: private, no-store` が付いていること、プロキシがそれを尊重していることを確認してください。
- サインアウトして、同じルートに再度アクセスします。リダイレクトされるか、サインアウト状態のコンテンツが表示されることを確認してください。
- 対象の Firebase プロジェクトを確認し、デプロイしたビルドにエミュレーターのアドレスや App Check のデバッグトークンが含まれていないことを確認します。
