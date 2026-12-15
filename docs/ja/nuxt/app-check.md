---
description: Nuxt VueFire で Firebase App Check を設定し、reCAPTCHA プロバイダーを選んで、ローカルで統合をテストします。
---

# Nuxt での App Check %{#App-Check-in-Nuxt}%

[Firebase App Check](https://firebase.google.com/docs/app-check) は、Firebase のサービスがアプリからのリクエストを識別するのに役立ちます。Authentication やセキュリティルールと併用してください。有効な App Check トークンがあっても、サインイン中のユーザーが識別されるわけではありません。

## プロバイダーを設定する %{#Configure-the-provider}%

Firebase コンソールでウェブアプリを登録し、[reCAPTCHA Enterprise](https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider) または [reCAPTCHA v3](https://firebase.google.com/docs/app-check/web/recaptcha-provider) を設定します。そのプロバイダーの公開サイトキーを、既存の Nuxt の設定にコピーしてください。

```ts
export default defineNuxtConfig({
  vuefire: {
    // appId を含め、Firebase ウェブアプリの設定はそのまま残しておく
    appCheck: {
      provider: 'ReCaptchaEnterprise',
      key: 'your-public-site-key',
      isTokenAutoRefreshEnabled: true,
    },
  },
})
```

reCAPTCHA v3 の場合は、`provider: 'ReCaptchaV3'` と、それに対応するサイトキーを使います。App Check の初期化はモジュールが行います。Nuxt はこれらの設定をブラウザーに公開するため、シークレットキーは `vuefire.appCheck` に含めないでください。

## サーバーレンダリング %{#Server-rendering}%

サーバープラグインには [Admin SDK](./environment-variables.md#Admin-SDK) と `vuefire.config.appId` が必要です。アカウントがトークンに署名できることを確認してください。Firebase で強制を有効にする前に、最初のサーバーレンダリングと、その後のブラウザーでのナビゲーションの両方からのリクエストを確認してください。

## デバッグトークン %{#Debug-Tokens}%

ローカル開発では、`appCheck` の中で `debug: true` を設定します。ブラウザーのコンソールを開き、生成されたトークンを Firebase の **App Check → Apps → Manage debug tokens** で登録してください。アプリを再読み込みして、読み取りを再試行します。

非公開の開発環境では、[`FIREBASE_APPCHECK_DEBUG_TOKEN`](./environment-variables.md#AppCheck) を指定することもできます。デバッグ用の認証情報は開発用のブラウザーに渡ります。トークンとデバッグビルドは非公開にし、漏洩したトークンは取り消してください。[Firebase のデバッグプロバイダーのガイド](https://firebase.google.com/docs/app-check/web/debug-provider)を参照してください。

本番ビルドでは、デバッグトークンが設定されていてもデバッグは無効になります。エミュレーターを使っていて明示的な Admin の認証情報がない場合、モジュールは App Check を無効にします。エミュレーターでの読み取りが成功しただけでは、強制が機能することは確認できません。

Nuxt を使わない Vue アプリについては、[Vue プラグインのセットアップ](/ja/guide/app-check.md)に従ってください。
