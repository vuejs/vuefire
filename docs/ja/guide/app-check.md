---
description: VueFire を使って Vue アプリに Firebase App Check を設定し、ローカル開発中に検証済みのリクエストをテストします。
---

# Firebase App Check %{#Firebase-App-Check}%

[App Check](https://firebase.google.com/docs/app-check) は、Firebase がアプリからのリクエストを検証するのに役立ちます。ユーザーの識別には Authentication を、ユーザーの操作の認可にはセキュリティルールを使ってください。Nuxt では、[モジュールを設定](/ja/nuxt/app-check.md)します。

## インストール %{#Installation}%

Firebase App Check にウェブアプリを登録し、[reCAPTCHA Enterprise](https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider) または [reCAPTCHA v3](https://firebase.google.com/docs/app-check/web/recaptcha-provider) を選択します。選択したプロバイダーの**公開サイトキー**を指定してください。Vite でビルドする Vue 3 アプリでは、マウントの前にクライアントモジュールを登録します。

```js
import { createApp } from 'vue'
import { ReCaptchaEnterpriseProvider } from 'firebase/app-check'
import { VueFire, VueFireAppCheck } from 'vuefire'
import { firebaseApp } from './firebase'
import App from './App.vue'

const app = createApp(App)
app.use(VueFire, {
  firebaseApp,
  modules: [
    VueFireAppCheck({
      provider: new ReCaptchaEnterpriseProvider('your-public-site-key'),
      isTokenAutoRefreshEnabled: true,
      debug: import.meta.env.DEV,
    }),
  ],
})
app.mount('#app')
```

v3 の場合は、`ReCaptchaV3Provider` をインポートし、v3 のサイトキーと組み合わせて使います。SSR アプリケーションでは、ブラウザー固有のプロバイダーはクライアントのエントリーポイントに置いてください。

SSR で保護されたデータを読み取るには、`firebase-admin` をインストールし、App Check トークンを発行できる認証情報をサーバーに設定します。サーバーのエントリーポイントでのみ、VueFire のインストール後、データの読み取り前に、リクエスト用の Vue アプリと `appId` を設定した Firebase ウェブアプリを渡します。

<!-- stable -->
**VueFire 3.1.9 から 3.3.0 まで**のバージョンで `vuefire/server` を使う場合は、`consola` を別途インストールしてください。
<!-- end -->

<!-- next -->
**VueFire 3.4**（未リリース）以降は、`consola` が自動的にインストールされます。
<!-- end -->

```js
import { ensureAdminApp, VueFireAppCheckServer } from 'vuefire/server'

VueFireAppCheckServer(app, ensureAdminApp(), firebaseApp)
```

## ローカルとデプロイ後のリクエストを検証する %{#Verify-local-and-deployed-requests}%

ローカル開発では、生成されたデバッグトークンを **Firebase Console → App Check → Apps → Manage debug tokens** で登録します。ページを再読み込みして、読み取りを試してください。デバッグトークンは公開しないでください。[Firebase のデバッグプロバイダーのガイド](https://firebase.google.com/docs/app-check/web/debug-provider)を参照してください。

VueFire は本番環境ではデバッグ設定を無視します。保護を強制する前に、デプロイ先のドメインの App Check 指標を確認してください。リクエストが失敗する場合は、プロバイダー、サイトキー、登録済みのドメイン、Firebase アプリ ID を確認してください。
