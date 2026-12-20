---
description: VueFire 3.4 とともに nuxt-vuefire 1.3 にアップグレードし、Node.js の要件、モジュールの設定、サーバーレンダリングを確認します。
---

# Nuxt VueFire 1.3 へのアップグレード %{#Upgrade-to-Nuxt-VueFire-1-2}%

**Nuxt VueFire 1.3** は Nuxt 3.6.2 以降を使用しているか確認します。`nuxt-vuefire` と `vuefire` は一緒にアップグレードしてください。1.3 のモジュールには、Node.js 22 以降と、3.4.0 以降の VueFire の安定版が必要です。ローカル、CI、デプロイの各ランタイムについて、[インストールの要件](./getting-started.md#Installation)を確認してください。

```sh
npm install nuxt-vuefire@1.3.0 vuefire@3.4.0
```

既存の SDK のバージョンが[ピア依存関係の範囲](./getting-started.md#Installation)を満たしていれば、そのまま使い続けられます。

Nuxt がインストール済みモジュールの宣言する最低バージョンを下回ると、VueFire は無効になり、「Module `vuefire` is disabled」と表示されます。その場合、`import { useCurrentUser } from '#imports'` などの明示的なインポートでビルドに失敗することがあります。

開発環境と本番環境でアプリを確認してください。Firestore を使っている場合は、サーバーレンダリングされたページを再読み込みし、[ハイドレーション](./ssr.md#What-runs-where)後もタイムスタンプがメソッドを持っていることを確認します。

- [セッション Cookie](./auth.md#Session-Cookie) を使う場合は、リダイレクトする前に `auth/login-blocked` を処理してください。Cookie の準備中に別のログインやログアウトが始まると、進行中のログインが中断されることがあります。
- ペイロードに Firestore の値が含まれる可能性がある場合は、[Firestore ペイロードハンドラー](./configuration.md#Firestore-payloads)を有効にしておきます。Auth のみを使う場合は `firestorePayload: false` を設定できます。

## サーバーで実行されるコードを確認する %{#Check-code-that-runs-on-the-server}%

- `useCurrentUser()` と `getCurrentUser()` は、現在の Nuxt のコンテキスト内で呼び出してください。モジュールレベルでの呼び出しは、setup、ミドルウェア、プラグインの中に移します。
- 表示にはハイドレーションされたプロフィールを使います。ID トークンを読み取るコードや Firebase のユーザーメソッドを呼び出すコードは、ブラウザーの Auth インスタンスを待つ必要があります。SSR のユーザーペイロードには、トークンや API キーが含まれなくなりました。
- Nuxt の外で SSR を手動で扱っている場合は、[VueFire 3.3 の移行メモ](https://github.com/vuejs/vuefire/blob/v3.3.0/CHANGELOG.md)を確認してください。Nuxt モジュールは、リクエストを分離するための Vue アプリをすでに提供しています。

## セッションとデプロイを確認する %{#Check-sessions-and-deployment}%

1. サーバーが Firebase Auth のユーザーを読み取れることを確認します。[セッションの取り消しの確認](./auth.md#Session-Cookie)はデフォルトで有効です。
2. `/api/__session` の応答を独自に処理している場合は、1.1 からの移行時に判定条件を更新してください。Nuxt VueFire 1.2 以降、発行から 5 分を超えた ID トークンには `401`（以前は `301`）、Cookie の作成に失敗した場合には `500`（以前は `401`）が返されます。ブラウザーからのリクエストは、同一オリジンの JSON を送信する必要があります。リバースプロキシの背後では、[オリジンのチェック](./auth.md#Check-the-session-endpoint)が公開ホストを参照できるように、`X-Forwarded-Host` と `X-Forwarded-Proto` を転送してください。
3. 認証済みのページを再読み込みし、`Cache-Control: private, no-store` が付いていることを確認します。サインアウトしてから再度読み込み、非公開のデータが表示されなくなったことを確認してください。
4. 非公開の本番モードのテストでは、`VUEFIRE_EMULATORS=1` を `VUEFIRE_EMULATORS=true` に置き換えます。デプロイ時にはこのフラグを削除してください。本番ビルドでは App Check のデバッグ設定は無視されます。

リリースの全履歴については、[Nuxt VueFire の変更履歴](https://github.com/vuejs/vuefire/blob/nuxt-vuefire%401.3.0/packages/nuxt/CHANGELOG.md)を参照してください。
