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
| `null` | このアプリで利用できるユーザーがいません。サインインを促します。 |
| ユーザーオブジェクト | ID には `uid` を、表示名には `displayName` または `email` を使います。 |

アカウントが変わったときにリスナーを開始・停止するには、[現在のユーザーをリアクティブなソースとして](./realtime-data.md#Switch-subscriptions)使います。

<!-- next -->
`main`（未リリース、VueFire 3.5 で提供予定）では、サインアウトやアカウントの切り替え時に、`VueFireAuth()` が VueFire の保持しているデータも破棄します。そのため、新しいコンポーネントがそのデータから始まることはなくなります。Firestore 自体のキャッシュは消去されません。新しいリスナーは、サーバーが応答する前に、前のアカウントのドキュメントをそこから受け取ることがあります。

独自の SSR で、サーバーがサインイン済みのユーザー向けにページをレンダリングした場合は、クライアント側の `VueFireAuth(initialUser)` にそのユーザーを渡します。テナントを固定する場合は `VueFireAuth({ tenantId, initialUser })` を使います。ユーザーが設定済みのテナントに属していない場合や、ブラウザーのセッションが一致しない場合、VueFire はそのユーザーのキャッシュ済みデータを破棄します。セッションが一致しないと最初のペイロードが破棄されることがあるため、差し替え用の状態を渡す前に、`useSSRInitialState()` で最初のレンダリング時のストアを復元します。`createServerUser()` の結果はシリアライズできないため、`uid` と `tenantId`、およびページに表示するフィールド（`displayName` など）を含むプレーンなオブジェクトを送ってください。Nuxt では自動的に行われます。

アカウントの切り替え時に、そのアカウントのデータを表示するコンポーネントを再マウントするには、`:key="JSON.stringify(user ? [user.tenantId ?? null, user.uid] : null)"` を使います。異なるテナントで UID が同じ場合もキーが変わります。
<!-- end -->

### ユーザーの読み込みを待つ %{#Wait-for-the-user-to-be-loaded}%

ブラウザーでは `VueFireAuth()` でサインインを追跡します。ガードに `app` を渡しても、ブラウザーのセッションはサーバーには届きません。SSR ではリクエストごとに Vue アプリとルーターを作成します。検証済みのユーザーをリスナーが上書きしないように、サーバーでは `VueFireAuth()` を**含めずに** VueFire をインストールします。`firebase-admin` をインストールし、Admin の認証情報と `__session` という名前の [Firebase セッション Cookie](https://firebase.google.com/docs/auth/admin/manage-cookies) を設定してください。

**VueFire 3.4**以降は、`consola` が自動的にインストールされます。

**VueFire 3.1.9 から 3.3.0 まで**のバージョンで `vuefire/server` を使う場合は、`consola` を別途インストールしてください。

この独自の構成では、アプリ、SSR ルート、`/api/session` を同じ HTTPS サーバーから直接配信し、`__session` とブラウザー ID の両方の Cookie を受け取れるようにします。[Firebase Hosting](https://firebase.google.com/docs/hosting/manage-cache#using_cookies) から Cloud Functions や Cloud Run へのリライトでは `__session` しか転送されないため、この 2 つの Cookie を使う構成は利用できません。

すべてのタブで `__session` を共有します。Auth のローカル永続化を使い、全タブで同じアカウントを使用してください。この SSR フローでは `browserSessionPersistence` を使わないでください。

上のポップアップの例はブラウザーだけで認証する場合のものです。SSR ではサインインとサインアウトの呼び出しを以下の関数に置き換え、サーバーが発行した CSRF トークンを渡します。Cookie への交換後も `VueFireAuth()` とクライアント側のガードがユーザーを識別できるよう、ブラウザーのサインイン状態を維持します。両方の処理が完了してから移動し、失敗した場合はエラーを表示して再試行できるようにします。 ポップアップでのサインイン後に Cookie の作成に失敗した場合は、現在のユーザーで `signInWithSession` を再実行する専用の再試行ボタンを用意します。元の切り替えボタンを押すとサインアウトしてしまいます。

ブラウザーでログイン中に `__session` が期限切れになった場合は、同じ再試行ボタンでポップアップを開かずに新しい Cookie を要求できます。 明示的なログアウト時はサーバーにその時刻を記録します。他のタブにユーザーがキャッシュされている可能性があるため、検証済みの `auth_time` がログアウト時刻より後の場合にのみ新しい Cookie を発行してください。

サーバーが直近のログインを要求した場合は、`signInWithSession(auth, csrfToken, true)` を呼び出すボタンを用意します。ID トークンを更新するだけでは `auth_time` は変わりません。 Firebase の時刻は秒単位です。ログアウトとログインが同じ秒に発生した場合は、厳密な比較を維持し、次の秒に再認証してください。

すべてのタブで同じ排他ロックを使い、Cookie の応答とブラウザーの Auth 更新が両方完了するまで保持します。競合する操作は即座に失敗するため、再試行を案内できます。この例ではセキュアコンテキストで Web Locks API と `AbortSignal.timeout()` を使用します。 タイムアウトした場合、サーバーで変更が確定している可能性があるため、新しい CSRF トークンを取得してから再試行してください。

```js
// client/session.js
import { GoogleAuthProvider, reauthenticateWithPopup, signInWithPopup, signOut } from 'firebase/auth'

async function updateCookie(idToken, csrfToken) {
  const response = await fetch('/api/session', {
    method: 'POST',
    signal: AbortSignal.timeout(10_000),
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
    body: JSON.stringify({ idToken }),
  })
  if (!response.ok) throw new Error('Could not update the server session')
}

function withSessionLock(action) {
  return navigator.locks.request('vuefire-session', { ifAvailable: true }, (lock) => {
    if (!lock) throw new Error('A session change is in progress')
    return action()
  })
}

export async function signInWithSession(auth, csrfToken, reauthenticate = false) {
  return withSessionLock(async () => {
    const provider = new GoogleAuthProvider()
    let user = auth.currentUser
    if (!user || user.tenantId !== auth.tenantId) {
      user = (await signInWithPopup(auth, provider)).user
    } else if (reauthenticate) {
      await reauthenticateWithPopup(user, provider)
    }
    await updateCookie(await user.getIdToken(reauthenticate), csrfToken)
  })
}

export async function signOutWithSession(auth, csrfToken) {
  return withSessionLock(async () => {
    await updateCookie(null, csrfToken)
    await signOut(auth)
  })
}
```

アプリに `POST /api/session` を実装し、リクエストのオリジンと CSRF トークンを検証します。直近のサインインで発行された検証済みの ID トークンから Admin SDK でセッション Cookie を作成し、`__session` に `HttpOnly`、`Secure`、`SameSite=Lax`、`Path=/` を設定します。`idToken: null` の場合は、元のパスとドメインを使い、`Max-Age=0` で同じ Cookie を失効させます。Cookie の設定または削除が完了してから成功を返します。

リクエスト中は両方の操作を無効にします。遅延した応答でセッションが復活しないよう、別の `HttpOnly` Cookie に不透明なブラウザー ID を保存し、ログアウト後も保持します。CSRF トークンをこの ID とサーバー側のバージョンに関連付けます。確定時にはバージョンを検証してから増やし、この ID と新しいバージョンに対応する `__session` Cookie のハッシュ値を保存する処理をアトミックに行います（ログアウト時はハッシュ値を削除します）。古いリクエストは拒否し、次の操作前に新しい CSRF トークンを取得します。`installServerAuth` を呼び出す前に、ミドルウェアでハッシュ値がそのブラウザーの現在の記録と一致しない Cookie を無視してください。

サーバーのエントリーポイントでリクエストごとに検証済みのユーザーを取得します。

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

この例はクライアント側だけで認証する場合に限ります。タブごとに異なるアカウントを使うと、共有 Cookie によって SSR で別のユーザーのデータが表示されるおそれがあります。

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

## Auth のテナントを選択する %{#Choose-an-Auth-tenant}%

VueFire 3.4 では、サインインする前にブラウザーで `auth.tenantId = 'tenant-a'` を設定します。ページを再読み込みするたびに設定し直してください。`tenantId` を変更しても `auth.currentUser` はサインインしたままです。保存したセッションを分けるには、テナントごとに[異なる名前の Firebase アプリ](https://docs.cloud.google.com/identity-platform/docs/multi-tenancy-authentication)を使い、Auth インスタンスごとにテナントを固定します。

SSR ではサーバーの設定から `tenantId` を読み取ります。ID トークンの検証、セッション Cookie の作成と検証、`getUser(uid)` の呼び出しには、すべて `const tenantAuth = getAuth(admin).tenantManager().authForTenant(tenantId)` を使います。同じ UID のプロジェクト アカウントで代用しないでください。テナントごとにホストを分けるなどして、`__session` Cookie を分離します。

VueFire 3.4 では、`installServerAuth()` 内の `claims` と `user` の宣言を両方変更します。`tenantAuth.verifySessionCookie(cookie, true)` で Cookie を検証し、`tenantAuth.getUser(claims.uid)` でユーザーを取得します。Cookie がない場合や検証に失敗した場合は、ユーザーを取得せずに `user` を `null` に設定します。

<!-- next -->
`main`（未リリース、VueFire 3.5 で提供予定）では、ブラウザーで VueFire を登録するときにテナントを指定できます。

```js
app.use(VueFire, {
  firebaseApp,
  modules: [VueFireAuth({ tenantId: 'tenant-a' })],
})
```

引き続き `VueFireAuth(initialUser)` も使えます。`VueFireAuthWithDependencies()` では、`tenantId` を `dependencies` と同じ階層に指定します。初期ユーザーや復元されたユーザーが別のテナントに属している場合や、どのテナントにも属していない場合、`useCurrentUser().value` は `null` になります。VueFire は SDK のセッションを維持するため、SDK でサインイン済みのユーザーを使う前に `auth.currentUser?.tenantId` を確認してください。

`main` の `decodeSessionCookie()` は、対象のテナント ID を渡さないとテナントの Cookie を拒否します。上の `installServerAuth()` で、`claims` と `user` の宣言を次のように置き換えてください。

```js
const tenantId = 'tenant-a'
const tenantAuth = getAuth(admin).tenantManager().authForTenant(tenantId)
const claims = await decodeSessionCookie(cookies[AUTH_COOKIE_NAME], admin, true, tenantId)
const user = claims ? createServerUser(await tenantAuth.getUser(claims.uid)) : null
```
<!-- end -->
