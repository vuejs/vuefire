---
description: Firebase の公開ウェブ設定をサーバーの認証情報から切り離し、Nuxt VueFire 用の環境変数を設定します。
---

# 環境変数 %{#Environment-variables}%

Nuxt VueFire は、Firebase ウェブアプリの初期化には公開の設定を、Admin SDK には別のサーバー用の設定を使います。デプロイ用の変数はホスト側で設定してください。ビルド済みのサーバーを起動するとき、Nuxt はローカルの `.env` ファイルを読み込みません。

## 公開のウェブアプリ設定 %{#Public-web-app-settings}%

Nuxt に上書きさせるフィールドを宣言します。以下の空文字列はプレースホルダーです。アプリを起動する前に、対応する値を指定してください。

```ts
export default defineNuxtConfig({
  modules: ['nuxt-vuefire'],
  vuefire: {
    config: {
      apiKey: '',
      authDomain: '',
      projectId: '',
      appId: '',
    },
  },
})
```

```dotenv
NUXT_PUBLIC_VUEFIRE_CONFIG_API_KEY=your-web-api-key
NUXT_PUBLIC_VUEFIRE_CONFIG_AUTH_DOMAIN=your-project.firebaseapp.com
NUXT_PUBLIC_VUEFIRE_CONFIG_PROJECT_ID=your-project
NUXT_PUBLIC_VUEFIRE_CONFIG_APP_ID=your-web-app-id
```

Nuxt はこれらの値を `useRuntimeConfig().public.vuefire.config` で公開します。静的サイトとして生成する場合は、ビルド時に値を指定し、変更後はサイトを再生成してください。[Nuxt のランタイム設定](https://nuxt.com/docs/4.x/guide/going-further/runtime-config)を参照してください。

## Admin SDK %{#Admin-SDK}%

[SSR のセッション](./auth.md#Session-Cookie)や[サーバーでの App Check](./app-check.md#Server-rendering) では、どのプラグインを含めるかをモジュールがセットアップ中に決定します。ビルド時に認証情報のパスを指定して実行中のサーバーで認証情報を利用できるようにするか、App Hosting でランタイムのロールを設定してください。ビルド後に変数を追加するだけでは、不足しているプラグインは追加されません。

- **ローカル開発** — [エミュレーター](./emulators.md)を使うことをおすすめします。サービスアカウントが必要な場合は、`GOOGLE_APPLICATION_CREDENTIALS` にリポジトリ外の非公開ファイルを指定してください。相対パスは、モジュールが Nuxt プロジェクトのルートから解決します。
- **Firebase App Hosting** — `vuefire.useRole: true` を設定し、`GOOGLE_APPLICATION_CREDENTIALS` を設定しないでおくと、アプリケーションのデフォルト認証情報が使われます。それでも、ランタイムのアカウントには有効にした操作に対する権限が必要です。
- **その他のホスト** — マウントした認証情報ファイルを使うか、ホストのシークレットマネージャーを通じて、1 行のサービスアカウント JSON を `GOOGLE_APPLICATION_CREDENTIALS` として指定します。インラインの JSON は、プラットフォームの認証情報よりも優先されます。

```dotenv
GOOGLE_APPLICATION_CREDENTIALS=/path/to/private/service-account.json
```

サービスアカウントのデータは、決して `NUXT_PUBLIC_*`、`vuefire.config`、クライアントのコードに含めないでください。ローカルの `.env` や認証情報のファイルは、バージョン管理の対象外にしてください。

## App Check %{#AppCheck}%

開発中、`appCheck.debug` が未設定または `true` の場合、`FIREBASE_APPCHECK_DEBUG_TOKEN` で[登録済みのデバッグトークン](./app-check.md#Debug-Tokens)を指定できます。これは非公開の環境でのみ使ってください。明示的に `debug: false` を指定すると、この上書きは無効になります。本番ビルドではデバッグは無効です。

## デバッグ用のユーティリティ %{#Debugging-utilities}%

[エミュレーターの検出](./emulators.md)は、開発中はデフォルトで実行されます。本番モードでのテストでは、ビルドの前に `VUEFIRE_EMULATORS=true` を設定してください。それ以外の値では検出は有効にならず、`vuefire.emulators: false` が常に優先されます。

Hub が報告したサービスについては、次の変数で検出されたアドレスを上書きできます。URL スキームを付けずに、`host:port` の形式で指定してください。

| サービス | 変数 |
| --- | --- |
| Firestore | `FIRESTORE_EMULATOR_HOST` |
| Realtime Database | `FIREBASE_DATABASE_EMULATOR_HOST` |
| Authentication | `FIREBASE_AUTH_EMULATOR_HOST` |
| Storage | `FIREBASE_STORAGE_EMULATOR_HOST` |
| Functions | `FIREBASE_FUNCTIONS_EMULATOR_HOST` |

本番のアプリをビルドしてデプロイする前に、テスト用の上書き設定を削除してください。
