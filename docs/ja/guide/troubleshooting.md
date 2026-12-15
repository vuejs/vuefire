---
description: 小さなローカルの例を使って、VueFire での空の結果、拒否された読み取り、サインインの問題、ハイドレーションの問題を診断します。
---

# VueFire のトラブルシューティング %{#Troubleshoot-VueFire}%

小さなコンポーネントと、内容がわかっているレコードから始めてください。ルールや認証情報を変更する前に、[ローカルエミュレーター](/ja/cookbook/prototyping.md)またはテスト用プロジェクトで問題を再現します。

## リストが空になる %{#A-list-is-empty}%

1. まず `pending` と `error` を確認します。空の配列は、最初の読み取りがまだ実行中であるか、アクセスが拒否されたことを意味する場合があります。[読み込み状態](/ja/cookbook/loading-state.md)を参照してください。
2. プロジェクト ID とデータベースを確認します。`todos` という Firestore のコレクションと、`todos` という Realtime Database のパスは別のソースです。
3. 読み取り権限のあるレコードとクエリを比較します。`false` を条件とする真偽値のフィルターでは、文字列の `"false"` やフィールドがないレコードは除外されます。必要なインデックスがあれば、Firebase のエラーで確認してください。

## 書き込んだデータが消える %{#A-write-disappears}%

Vue の ref を変更しても、Firebase にデータは保存されません。[SDK による書き込み](./writing-data.md)を使い、その Promise を await してください。拒否された書き込みは、Firebase がロールバックするまでの短い間、ローカルのリスナーに表示されることがあります。書き込みのエラーは、読み取りのエラーとは別に処理してください。

## ナビゲーション後も前のドキュメントが表示される %{#Navigation-shows-the-previous-document}%

ドキュメント参照を一度だけ作成すると、その時点のルートパラメーターが固定されます。再購読できるように、computed ref またはゲッターをバインディングに渡してください。ID が利用可能になるまでは `null` を返します。[購読の切り替え](./realtime-data.md#Switch-subscriptions)を参照してください。

## 再読み込みすると認証情報が失われる %{#Authentication-is-missing-on-reload}%

最初のナビゲーションの前に `VueFireAuth()` をインストールしてください。リダイレクトするかどうかを判断する前に、`getCurrentUser()` を待ちます。サーバーはブラウザーのローカルの Auth 状態を読み取れません。Nuxt の場合は、[セッション Cookie](/ja/nuxt/auth.md#Session-Cookie) を確認してください。

## サーバーの HTML がブラウザーと異なる %{#Server-HTML-differs-from-the-browser}%

各リクエストが独自の Vue アプリを持っていること、クライアントがマウント前に状態を復元していること、クエリが[個別の SSR キー](./ssr.md#Manual-SSR-keys)を使っていることを確認してください。非公開のデータを、共有されるモジュールレベルの ref に保持しないでください。

## ファイルがダウンロードできない %{#A-file-does-not-download}%

`storageBucket`、大文字と小文字を含むオブジェクトのパス、ユーザーの読み取り権限を確認してください。アプリの外でオブジェクトを置き換えた場合は、[URL のバインディング](./storage.md#Downloading-Files)で `refresh()` を呼び出します。

## 再現可能な問題を報告する %{#Report-a-reproducible-problem}%

Vue、VueFire、Firebase、および該当する場合は Nuxt のバージョン、問題を再現する最小限のコンポーネント、レンダリングモード、期待される結果を含めてください。[issue を作成する](https://github.com/vuejs/vuefire/issues)前に、非公開のデータ、トークン、サービスアカウントの認証情報を削除してください。
