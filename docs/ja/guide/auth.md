---
description: VueFireAuth を登録し、ユーザーのサインインとサインアウト、現在の Firebase ユーザーの読み取り、Vue Router のルートの保護を行います。
---

# Firebase Authentication %{#Firebase-Authentication}%

サインイン中のユーザーを追跡するには `VueFireAuth()` を、セッションを変更するには Firebase Auth のメソッドを使います。Nuxt の場合は、[モジュールで Auth を有効にし](/ja/nuxt/auth.md)、リクエストを考慮したヘルパーを使ってください。

## インストール %{#Installation}%

Firebase Authentication でサインインプロバイダーを有効にします。Vue 3 アプリでは、[VueFire を登録する](./getting-started.md#Setup)ときに Auth モジュールを追加します。

```js
// src/main.js
import { createApp } from 'vue'
import { VueFire, VueFireAuth } from 'vuefire'
import { firebaseApp } from './firebase'
import App from './App.vue'

const app = createApp(App)
app.use(VueFire, { firebaseApp, modules: [VueFireAuth()] })
app.mount('#app')
```

## Auth インスタンス %{#Auth-instance}%

Auth にアクセスするには、setup の中で `useFirebaseAuth()` を使います。サーバー上では `null` を返します。ブラウザーでのサインインメソッドは、ユーザーの操作をきっかけに実行してください。

### プロバイダー %{#Providers}%

[Google ログイン](https://firebase.google.com/docs/auth/web/google-signin)を使うには、Google プロバイダーを有効にし、サイトのドメインを承認します。このコンポーネントはポップアップを使います。

```vue
<script setup>
import { ref } from 'vue'
import { GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth'
import { useCurrentUser, useFirebaseAuth } from 'vuefire'

const auth = useFirebaseAuth()
const user = useCurrentUser()
const message = ref('')

async function toggleSession() {
  if (!auth) return
  message.value = ''
  try {
    if (user.value) await signOut(auth)
    else await signInWithPopup(auth, new GoogleAuthProvider())
  } catch {
    message.value = 'Could not update your session. Please try again.'
  }
}
</script>

<template>
  <p v-if="user === undefined">Checking sign-in…</p>
  <template v-else>
    <p v-if="user">Hello {{ user.displayName || user.email || user.uid }}</p>
    <button @click="toggleSession">{{ user ? 'Sign out' : 'Sign in with Google' }}</button>
  </template>
  <p v-if="message" role="alert">{{ message }}</p>
</template>
```

リダイレクトを使う場合は、`firebase/auth` から `signInWithRedirect` と `getRedirectResult` をインポートします。クリックハンドラーでリダイレクトを開始し、ブラウザーが戻ってきた後にその結果を読み取ります。[Firebase のリダイレクトに関するガイダンス](https://firebase.google.com/docs/auth/web/redirect-best-practices)を参照してください。

## 現在のユーザー %{#Current-User}%

`useCurrentUser()` は ref を返します。JavaScript では `user.value` を、テンプレートでは `user` をそのまま使います。

| 値 | 表示する内容 |
| --- | --- |
| `undefined` | Firebase が初期セッションをまだ解決中です。 |
| `null` | ユーザーはサインアウトしています。サインインを促します。 |
| ユーザーオブジェクト | ID には `uid` を、表示名には `displayName` または `email` を使います。 |

アカウントが変わったときにリスナーを開始・停止するには、[現在のユーザーをリアクティブなソースとして](./realtime-data.md#Switch-subscriptions)使います。

### ユーザーの読み込みを待つ %{#Wait-for-the-user-to-be-loaded}%

ブラウザーでは `VueFireAuth()` でサインインを追跡します。ガードに `app` を渡しても、ブラウザーのセッションはサーバーには届きません。SSR ではリクエストごとに Vue アプリとルーターを作成します。検証済みのユーザーをリスナーが上書きしないように、サーバーでは `VueFireAuth()` を**含めずに** VueFire をインストールします。`firebase-admin` と `consola` をインストールし、Admin の認証情報と `__session` という名前の [Firebase セッション Cookie](https://firebase.google.com/docs/auth/admin/manage-cookies) を設定してください。

```js
// server/auth.js
import { getAuth } from 'firebase-admin/auth'
import { VueFire } from 'vuefire'
import {
  AUTH_COOKIE_NAME,
  createServerUser,
  decodeSessionCookie,
  ensureAdminApp,
  VueFireAuthServer,
} from 'vuefire/server'

export async function installServerAuth(app, firebaseApp, cookies) {
  app.use(VueFire, { firebaseApp })
  const admin = ensureAdminApp()
  const claims = await decodeSessionCookie(cookies[AUTH_COOKIE_NAME], admin)
  const user = claims ? createServerUser(await getAuth(admin).getUser(claims.uid)) : null
  VueFireAuthServer(firebaseApp, app, user)
}
```

非同期のサーバーエントリーで、解析したリクエストの Cookie を使って `await installServerAuth(app, firebaseApp, cookies)` を実行してから、ガードを登録してナビゲーションを開始します。Cookie がない場合や無効な場合、ユーザーは `null` になります。これでガードが VueFire のユーザーを取得できますが、サーバー側の Firebase ウェブ SDK にはサインインしません。

`getCurrentUser()` は初期状態が解決されるまで待機します。最初のナビゲーションも対象にするため、Vue Router のガードは VueFire をインストールした後、`app.use(router)` の前に登録してください。この例では、設定済みのルーターと公開の `/login` ページがあることを前提としています。 このリクエスト用に作成した Vue アプリを渡すと、インジェクションコンテキストがなくてもガードが対応する Firebase アプリを取得できます。

```js
import { getCurrentUser } from 'vuefire'

router.beforeEach(async (to) => {
  if (!to.meta.requiresAuth) return
  const user = await getCurrentUser(undefined, app)
  if (!user) return '/login'
})
```

ガードはナビゲーション時に実行されます。すでに開いているページでログアウトに反応するには、そのページまたはレイアウトで `useCurrentUser()` を監視してください。データの権限は [Firebase セキュリティルール](https://firebase.google.com/docs/rules)で強制します。

## Auth の依存関係をカスタマイズする %{#Customize-Auth-dependencies}%

永続化やポップアップリゾルバーを制御する必要がある場合は、modules 配列の `VueFireAuth()` を `VueFireAuthWithDependencies()` に置き換えます。たとえば、ブラウザーのセッションを 1 つのタブ内に保つには、次の依存関係をインポートし、配列で `authModule` を使います。

```js
import { VueFireAuthWithDependencies } from 'vuefire'
import { browserPopupRedirectResolver, browserSessionPersistence } from 'firebase/auth'

const authModule = VueFireAuthWithDependencies({
  dependencies: {
    persistence: [browserSessionPersistence],
    popupRedirectResolver: browserPopupRedirectResolver,
  },
})
```

その他の環境については、[Firebase Auth の依存関係](https://firebase.google.com/docs/auth/web/custom-dependencies)を参照してください。
