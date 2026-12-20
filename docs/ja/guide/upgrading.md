---
description: VueFire 3.3 から 3.4 にアップグレードし、既存のバインディングでリクエストの状態、名前付きの Firebase アプリ、権限エラーを確認します。
---

# VueFire 3.4 へのアップグレード %{#Upgrade-to-VueFire-3-3}%

Vue アプリに VueFire 3.4 をインストールします。対応するバージョンの Firebase SDK をお使いの場合は、そのまま使用できます。

```sh
npm install vuefire@3.4.0
```

Nuxt の場合は、[両方のパッケージを一緒にアップグレード](/ja/nuxt/upgrading.md)してください。VueFire 2 から移行する場合は、[移行ガイド](/ja/cookbook/migration-v2-v3.md)から始めてください。

- Vue 2.7 または 3.2 の [Options API](./getting-started.md#Options-API) でデータベースをバインドするには、VueFire 3.4 にアップグレードしてください。
- クライアント側でアクセスが拒否された後、同じ Firestore インスタンスで[同じドキュメントやクエリを再度バインド](./realtime-data.md#Subscription-state)すると、VueFire はサーバーの確認を待ちます。オフラインで読み込み中とエラーの表示を確認してください。
- VueFire 3.4 では、アクセスが拒否されると、Options API でバインドした Realtime Database のリストは `null` ではなく `[]` に戻ります。
- Vite を使い、`devalue` で Firestore データをシリアライズする場合は、[`VueFireVite()`](./ssr.md#Smaller-Firestore-client-bundles) を追加すると、本番用のクライアントビルドから未使用の Firestore エクスポートを除外できます。
- アップロードしたファイルを削除するには、バインディングの [`deleteObject()`](./storage.md#Deleting-a-file) を呼び出します。

VueFire 3.2 からアップグレードする場合は、以下の変更点も確認してください。

## サーバーレンダリングを確認する %{#Check-server-rendering}%

コンポーネントのセットアップと `app.runWithContext()` では、すでに Vue アプリが提供されています。そのコンテキストの外では、現在のリクエストの Vue アプリを明示的に渡してください。これは、複数の Vue アプリが 1 つの Firebase アプリを共有している場合に重要です。

```ts
import { usePendingPromises, useSSRInitialState } from 'vuefire'

// リクエストをレンダリングする前
const state = useSSRInitialState(undefined, firebaseApp, app)

// コンポーネント外でバインディングを登録した後
await usePendingPromises(firebaseApp, app)
```

Vue のコンテキスト外でサーバー側の Auth ヘルパーを使う場合は、`useCurrentUser(undefined, app)` または `await getCurrentUser(undefined, app)` を使います。[リクエストの分離](./ssr.md#Request-isolation-in-VueFire-3-3)を参照してください。

Vue 2.7 で SSR や名前付きの Firebase アプリを使う場合は、各ルートアプリで `VueFire(app, { firebaseApp })` を呼び出してください。[Vue 2 のセットアップ](./getting-started.md#Vue-2)を参照してください。

## コンポーネントの変更点を確認する %{#Check-changes-in-your-components}%

- **読み取りアクセス** — 読み取りが拒否されると、Firestore コレクションと `useDatabaseList()` は `[]` に戻ります。ドキュメント、オブジェクト、Storage の URL とメタデータは `null` になります。空の状態を表示する前に、[読み取りの失敗を処理](/ja/cookbook/loading-state.md)してください。
- **名前付きの Firebase アプリ** — `useFirebaseApp`、`useFirestore`、`useDatabase`、`useFirebaseStorage` に名前を渡すと、コンポーネント内も含めて、その名前のアプリが厳密に選択されます。存在しない名前を渡すとエラーが投げられます。インストールされたアプリを使うには、引数を省略してください。
- **Firestore のコンバーター** — VueFire はネストされたクラスインスタンスを保持し、その中の参照はたどりません。VueFire にたどらせたい参照を含むフィールドには、プレーンなオブジェクトを返してください。
- **App Check** — 本番ビルドでは debug オプションは無視されます。App Check を強制する前に、デプロイ後のプロバイダーを確認してください。

## サーバーの認証情報を確認する %{#Check-server-credentials}%

これらの変更は、サーバー上で動作する `vuefire/server` に影響します。

- **セッションの取り消し** — `decodeSessionCookie()` はデフォルトで取り消しを確認します。これには Firebase Auth のユーザーを読み取る権限が必要で、有効なセッションごとにリクエストが 1 回増えます。確認をスキップするには第 3 引数に `false` を渡します。その場合、取り消されたセッションは有効期限まで有効なままになります。
- **認証情報の優先順位** — `ensureAdminApp()` はファイルパスの場合も含め、最初に `GOOGLE_APPLICATION_CREDENTIALS` を確認します。これが未設定の場合に限り、`FIREBASE_PRIVATE_KEY` が Firebase のプラットフォームアカウントより優先されます。プラットフォームの認証情報を使う場合は両方の変数を解除してください。
- **エラーメッセージ** — Admin SDK の初期化中や App Check トークンの作成中に投げられるエラーには、元の SDK のメッセージとコードが含まれなくなりました。これらのメッセージで照合するのではなく、サーバーのログと設定を確認してください。

すべての変更点については、[3.4.0 のリリースノート](https://github.com/vuejs/vuefire/blob/v3.4.0/CHANGELOG.md)を参照してください。
