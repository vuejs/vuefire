---
description: Nuxt で Firebase Authentication を有効にし、セッション Cookie を使ってサーバーレンダリング中にサインイン中のユーザーを識別します。
---

# Nuxt での認証 %{#Authentication-in-Nuxt}%

サインインを追跡するには `auth: true` を使います。 SSR でユーザーを識別するには、[Admin SDK の認証情報](./getting-started.md#Configuring-the-Admin-SDK)を設定するか、[エミュレーター](./emulators.md)を起動します。

`nuxt-vuefire` 1.3 では、どちらもない場合は匿名でレンダリングし、ブラウザーでサインインできます。

非公開のページへの直接のリクエストでもユーザーを識別する必要がある場合は、[セッション Cookie を有効に](#Session-Cookie)してください。Firebase のウェブ設定は[はじめに](./getting-started.md#Configuration)のものをそのまま使います。

```ts
export default defineNuxtConfig({
  modules: ['nuxt-vuefire'],
  vuefire: {
    config: { /* Firebase ウェブアプリの設定 */ },
    auth: true,
  },
})
```

## サインインとサインアウト %{#Sign-in-and-sign-out}%

Firebase Authentication で Google をプロバイダーとして有効にし、アプリのドメインを承認済みドメインに追加します。ローカルでフローを試すには、[Auth エミュレーター](./emulators.md)を使ってください。モジュールはユーザーヘルパーを自動インポートします。サインインメソッドは `firebase/auth` からインポートします。

```vue
<script setup>
import { GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth'

const auth = useFirebaseAuth()
const user = useCurrentUser()
const message = ref('')

async function toggleSession() {
  if (!auth) return
  message.value = ''
  try {
    if (user.value) {
      await signOut(auth)
    } else {
      await signInWithPopup(auth, new GoogleAuthProvider())
    }
  } catch {
    message.value = 'Could not update your session. Please try again.'
  }
}
</script>

<template>
  <p v-if="user">Signed in as {{ user.displayName || user.email || user.uid }}</p>
  <button @click="toggleSession">{{ user ? 'Sign out' : 'Sign in with Google' }}</button>
  <p v-if="message" role="alert">{{ message }}</p>
</template>
```

`useFirebaseAuth()` はサーバー上では `null` を返します。リアクティブなプロフィールデータには `useCurrentUser()` を使ってください。ハイドレーション中の初期プロフィールには、`uid` や `displayName` などのフィールドが含まれます。完全な Firebase ユーザーを必要とするメソッドを呼び出す前に、ブラウザーで Firebase Auth の準備を待ってください。

## ルートを保護する %{#Protect-a-route}%

`getCurrentUser()` は Auth の初期状態を待ちます。サーバーが現在のリクエストを読み取れるように、コンポーネント、プラグイン、ルートミドルウェアの中で Nuxt の自動インポートを使ってください。それ以外のコンテキストでは、`nuxtApp.runWithContext()` の中で呼び出します。

SSR アプリでは、このミドルウェアを使う前に[セッション Cookie](#Session-Cookie) を有効にしてください。ブラウザーのみの認証では、クライアントでレンダリングされるルートで使います。`app/middleware/auth.ts`（Nuxt 3 では `middleware/auth.ts`）を作成します。

```ts
export default defineNuxtRouteMiddleware(async () => {
  const user = await getCurrentUser()
  if (!user) return navigateTo('/login')
})
```

このミドルウェアを、たとえば `app/pages/account.vue` のような非公開のページに適用します。リダイレクトのループを避けるため、ログインページは公開のままにしてください。

```vue
<script setup>
definePageMeta({ middleware: ['auth'] })
const user = useCurrentUser()
</script>

<template>
  <p v-if="user">Account {{ user.uid }}</p>
</template>
```

ミドルウェアが制御するのはナビゲーションです。データへのアクセスは [Firebase セキュリティルール](https://firebase.google.com/docs/rules)で強制し、サーバーのエンドポイントでは別途認可を検証してください。非公開のページを開いている間のサインアウトに対処するには、ページの setup でユーザーを監視します。

```ts
watch(user, (current, previous) => {
  if (previous && !current) return navigateTo('/login')
})
```

### 再読み込み時のリダイレクト %{#Redirects-on-reload}%

`<NuxtLink>` で `/account` を開けるのに、ページを再読み込みしたり URL に直接アクセスしたりすると `/login` にリダイレクトされる場合は、`nuxt.config.ts` の `routeRules` を確認してください。プリレンダリングでは、Nuxt はビルド時にユーザーのセッションがない状態でミドルウェアを実行します。そのため、セッション Cookie を有効にしていても、生成された HTML にリダイレクトが含まれることがあります。

保護するルートはすべてプリレンダリングの対象から除外してください。デフォルト設定では、`'**': { prerender: true }` というルールがなくても、`nuxt generate` が `/account` へのリンクをたどってページをプリレンダリングすることがあります。

- **SSR** では `'/account': { prerender: false }` を指定します。[Admin SDK を設定し、セッション Cookie を有効にした](#Session-Cookie) Nuxt サーバーを稼働させる必要があります。
- **ブラウザーのみで認証する場合**は `'/account': { prerender: false, ssr: false }` を指定します。静的ホスティングでは、`/account` へのリクエストに対して Nuxt が生成した SPA 用のフォールバックファイル `200.html` を返すようにリライトルールを設定します。`index.html` は[アプリ全体をクライアント側でレンダリングする場合](./deployment.md#Client-only-app)にのみ使ってください。

## Auth の依存関係をカスタマイズする %{#Customizing-your-Auth-dependencies}%

```ts
export default defineNuxtConfig({
  vuefire: {
    // ウェブアプリの設定はここに残しておく
    auth: {
      enabled: true,
      persistence: ['browserSession'],
    },
  },
})
```

- `persistence` のデフォルトは `['indexedDBLocal', 'browserLocal']` です。タブ単位で永続化するには `browserSession` を、ブラウザーの永続ストレージを使わないようにするには `inMemory` を使います。
- `popupRedirectResolver` のデフォルトは `'browser'` です。ポップアップやリダイレクトによるサインインを使わない場合にのみ、`false` に設定してください。
- `errorMap` のデフォルトは、開発環境では `'debug'`、本番環境では `'prod'` です。明示的なエラーマップを省略するには `false` に設定します。

基盤となる SDK のオプションについては、[Firebase Auth の依存関係](https://firebase.google.com/docs/auth/web/custom-dependencies)を参照してください。

## セッション Cookie %{#Session-Cookie}%

SSR を有効にし、[Admin SDK を設定](./getting-started.md#Configuring-the-Admin-SDK)します。サービスアカウントには、Auth のユーザーを読み取り、セッション Cookie を作成する権限が必要です。リモート署名を使う場合は、[Firebase のカスタムトークンのガイド](https://firebase.google.com/docs/auth/admin/create-custom-tokens#iam_api_not_enabled)に従って、IAM Service Account Credentials API を有効にし、適切な署名権限を付与してください。

```ts
export default defineNuxtConfig({
  vuefire: {
    // ウェブアプリの設定と Admin SDK の設定はここに残しておく
    auth: { enabled: true, sessionCookie: true },
  },
})
```

モジュールは新しい ID トークンを `/api/__session` に POST し、得られたセッションを `__session` Cookie に保存します。次のページリクエストでは、サーバーがレンダリングの前に Cookie を検証します。Cookie をクリアするにはサインアウトします。

<!-- next -->
**`main` の Auth テナント（未リリース、Nuxt VueFire 1.4 と VueFire 3.5 で提供予定）。** Nuxt VueFire 1.3 はプロジェクト単位で Cookie を検証します。VueFire 3.4 でテナントのセッションを使用している場合は、両方のパッケージを同時に更新してください。Core だけを更新すると、サインイン済みのユーザーにも SSR でゲスト向けのページが表示されることがあります。

デプロイごとに `nuxt.config.ts` で固定の `tenantId` を指定します。ブラウザとサーバーはこの ID を使ってサインインとセッションの検証を行います。テナント ID はクライアントのリクエストから取得しないでください。テナントごとにホストを分け、`__session` の有効範囲をそのホストに限定してください。

セッション Cookie を使用する場合、ウェブアプリと Admin SDK は実行時に同じ Firebase プロジェクトを使用する必要があります。環境変数の適用後に `config.projectId` と `admin.options.projectId` が異なる場合、サーバーはセッションを発行せず、ゲストとしてページを表示します。`admin.options.projectId` を指定していない場合は、`FIREBASE_CONFIG` のプロジェクトも確認してください。

```ts
export default defineNuxtConfig({
  vuefire: {
    // ウェブアプリの設定と Admin SDK の設定はここに残しておく
    auth: { tenantId: 'tenant-a', sessionCookie: true },
  },
})
```

ブラウザだけでサインインする場合は `sessionCookie` を省略します。`tenantId` を省略すると、サーバーはプロジェクトのセッションだけを受け付けます。Firebase が設定したテナントに属さないユーザーを復元すると、SDK ではサインインしたままでも `useCurrentUser().value` は `null` になります。SDK のユーザーを直接使用する前に `auth.currentUser?.tenantId` を確認してください。

同じホストで `tenantId` を削除すると、サーバーではゲストとして扱われても、ブラウザの `useCurrentUser()` が以前のテナントのユーザーを返すことがあります。ミドルウェアでもテナントを確認してください。

`tenantId` を変更または削除する前、または匿名ユーザーをサインアウトする前に、元のテナントで `await linkWithCredential(user, credential)` を使って[ログイン認証情報をアカウントにリンク](https://firebase.google.com/docs/auth/web/anonymous-auth)してください。リンクに成功してからサインアウトしてください。再度サインインするには、元の `tenantId` が設定されている必要があります。すでに変更または削除した場合は、リンクまたは再サインインの前に元の値に戻してください。データは別のテナントには移行されません。

リダイレクト後、セッション Cookie が設定される前に Firebase へのサインインが完了することがあります。Cookie の設定に失敗した場合やタイムアウトした場合、Nuxt は起動を中止します。ブラウザではサインインしたままでも、SSR ではゲストまたは以前のセッションとして扱われることがあります。セッションのエンドポイントを確認し、ページを再読み込みして再試行してください。

リダイレクトに失敗して Firebase がゲスト状態に戻った場合、Nuxt は Cookie が変わっていない場合に限り、SSR で使用したセッションを削除します。可能な限り、セッションエンドポイントは Cookie のパス内に配置してください。パス外に配置する場合は、Nuxt が 1 回のリクエストで Cookie を確認して削除できるよう、レンダリングされたページのパス配下の内部 `POST` リクエストを Nuxt に転送してください。

新しいクライアントより先に、新しいセッションのエンドポイントをデプロイしてください。古いサーバーは `X-VueFire-Verify-Only: 1` を無視し、Firebase がリダイレクトによるサインインを承認する前に `__session` を設定することがあります。その場合、ブラウザでサインインに失敗しても、SSR ではサインイン済みと表示されることがあります。ロールバックする際は、まずクライアントを以前のバージョンに戻してください。新しいクライアントを使用しているすべてのタブが再読み込みされるか閉じられるまで、新しいエンドポイントを維持してください。

セッション Cookie を使用する場合、テナント間、またはテナントとプロジェクトのアカウント間で切り替える前に、`await signOut(auth)` で復元されたユーザーをサインアウトしてください。Firebase が `auth.currentUser` にユーザーを復元した後は、VueFire が直接の切り替えを `auth/login-blocked` で拒否します。Firebase はユーザーの復元前にリダイレクトを処理することがあるため、`signInWithRedirect` を呼び出す前にサインアウトしてください。Firebase は新しいサインインを試みず、既存の匿名ユーザーを返すことがあります。

リバースプロキシが `/api` を使用している場合、`main`（未リリース）では `auth: { sessionCookie: { endpoint: '/mint' } }` を設定できます。パスは `/` で始めてください。Nuxt の `app.baseURL` が基準になります。各セグメントには ASCII 英字、数字、アンダースコア、ハイフンのみを使用してください。設定したパスへのリクエストを同一オリジンの Nuxt に転送してください。Cookie の名前とパスは変わりません。

パスの変更をデプロイするときもロールバックするときも、開いているすべてのタブが再読み込みされるまで、新旧両方のパスへの `POST` リクエストをセッションハンドラーに転送してください。古いクライアントは、ステータス `200` の代替 HTML ページをサインアウトの成功と誤認することがあります。この場合、セッション Cookie は残ります。
<!-- end -->

ログインやログアウトが完了してから、次の操作を開始してください。

**`nuxt-vuefire` 1.3.0 以降**、モジュールが Cookie のリクエストを準備している間に別のログインまたはログアウトが優先されると、Firebase は先のログインを `auth/login-blocked` エラーで拒否します。Firebase が認証情報を確認している間は、モジュールからログインをキャンセルできません。リダイレクトする前にこのエラーを処理してください。

デフォルトでは、Cookie は `secure: true`、`httpOnly: true`、`sameSite: 'lax'`、`path: '/'` を使います。Firebase のセッションの有効期間は 5 日間です。`maxAge`（秒単位）を含むオプションオブジェクトを渡すと、ブラウザーの Cookie の有効期間だけが変わります。Cookie の有効期間を長くしても、Firebase のセッションは延長できません。

**取り消しの確認はデフォルトで有効です**。検証では、有効な Cookie に対してユーザーの検索が追加で行われます。セッションが取り消されている、ユーザーが無効化または削除されている、あるいは検証に失敗した場合は、サインアウト状態でレンダリングされます。`sessionCookie: { checkRevoked: false }` を設定するとこの検索がスキップされ、取り消されたセッションが有効期限まで使える状態になる可能性があります。新しいセッションでは常に取り消しが確認されます。`vuefire/server` の `decodeSessionCookie()` も同じデフォルトを使います。[Firebase のセッション管理](https://firebase.google.com/docs/auth/admin/manage-cookies)を参照してください。

## セッションのエンドポイントを確認する %{#Check-the-session-endpoint}%

サインインして保護されたページを再読み込みし、その後サインアウトします。ブラウザーのネットワークパネルで `POST /api/__session` のステータスを確認してください。トークンや Cookie をログに出力しないでください。

<!-- next -->
`main` で上記のエンドポイントを設定した場合は、代わりに `POST /mint` を確認します。`app.baseURL` が `/store/` の場合は `POST /store/mint` です。

`main` のクライアントは、Cookie の設定時には `201` のみ、削除時には `204` のみを受け付けます。サインインまたはサインアウトがブロックされた場合は、アプリを再読み込みしてからもう一度お試しください。
<!-- end -->

| HTTP ステータス | 意味 |
| --- | --- |
| 201 | サーバーがセッション Cookie を設定しました。 |
| 204 | サインアウト時にサーバーが Cookie をクリアしました。 |
| 401 | ID トークンが無効か、発行から 5 分以上経過しています。再度サインインして新しいトークンを取得してください。 |
| 403 | JSON のコンテンツタイプと、同一オリジンのリクエストヘッダーを確認してください。 |
| 404 | Nuxt がアプリをビルドした時点で、SSR、Auth、`sessionCookie`、および Admin の認証情報またはエミュレーターの検出が有効になっていたことを確認してください。 |
| 500 | Admin SDK の設定と権限を確認してください。予期しない検証の失敗では、既存の Cookie は保持されます。 |

リバースプロキシの背後では、元のホストとプロトコルを `X-Forwarded-Host` と `X-Forwarded-Proto` で転送してください。ブラウザーが `Sec-Fetch-Site` を送らない場合、モジュールはオリジンの比較にこれらを使います。
