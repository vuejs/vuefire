---
description: Nuxt VueFire を Firebase Local Emulator Suite に接続し、認証、データ、セキュリティルールをローカルでテストします。
---

# ローカルエミュレーター %{#Local-emulators}%

Firebase Local Emulator Suite を使うと、サインインを試したり、テストデータを編集したり、セキュリティルールを動かしてみたりできます。Nuxt VueFire は、モジュールのセットアップ中に実行中のサービスを検出します。エミュレーターを起動することはありません。

## 先に Firebase を起動する %{#Start-Firebase-first}%

1. [Firebase CLI とエミュレーターの前提条件をインストール](https://firebase.google.com/docs/emulator-suite/install_and_configure)します。プロジェクトで `firebase init emulators` を実行し、使いたいサービスを選択してください。読み書きする予定のデータに対して、ローカルのルールを設定します。
2. CLI と `vuefire.config.projectId` の両方に、`demo-vuefire` のようなデモ用のプロジェクト ID を使います。こうすると、本番のプロジェクトデータから切り離して試せます。それらのサービスをテストする場合は、`databaseURL` と `storageBucket` を設定してください。
3. 1 つ目のターミナルで、選択したエミュレーターを起動します。使わないサービスはコマンドから削除してください。

```sh
firebase emulators:start --project demo-vuefire --only auth,firestore,database,storage
```

エミュレーターの準備ができたと CLI が報告したら、2 つ目のターミナルで Nuxt を起動します。

```sh
npm run dev
```

Nuxt のログで `Enabling firestore emulator` のようなメッセージを探してください。データを書き込む前に、プロジェクトとポートを確認します。Emulator UI で、`todos` の下に `text` が `Buy milk`、`done` が `false` のドキュメントを追加すると、[絞り込まれたリスト](./realtime-data.md#Filter-a-Firestore-collection)が更新されるはずです。

## 検出の仕組み %{#How-discovery-works}%

開発中、モジュールは `http://127.0.0.1:4400/emulators` の Emulator Hub に、Auth、Firestore、Realtime Database、Functions、Storage について問い合わせます。そして Hub が報告したサービスに接続します。Auth のコンポーザブルを使うには、別途 [Auth を有効に](./auth.md)する必要があります。

[セッション Cookie](./auth.md#Session-Cookie) を使っていて Admin の認証情報がない場合は、`vuefire.admin.options.projectId` にもエミュレーターのプロジェクト ID（たとえば `demo-vuefire`）を設定してください。設定しないと、サーバーがセッション Cookie を検証できず、サインイン中のユーザーがサインアウト状態でレンダリングされることがあります。

Hub に到達できない場合、アプリは設定済みの Firebase サービスにフォールバックすることがあります。Nuxt の読み込み後にエミュレーターを起動または変更した場合は、Nuxt を再起動してください。サービスが見つからない場合は、Hub のレスポンスを確認します。`firebase.json` ファイルがあるだけでは、SDK は接続されません。

Hub が別のホストにある場合は、`vuefire.emulators.host` にそのホスト名を設定します。ブラウザーとサーバーの両方が、報告されたサービスのアドレスに到達できる必要があります。自動接続を無効にするには、`vuefire.emulators` を `false` に設定します。

## 本番モードでのテスト %{#Production-mode-tests}%

本番ビルドを分離した環境でテストするには、ビルドの前に `VUEFIRE_EMULATORS=true` を設定し、テストが終わるまでエミュレーターを実行したままにしておきます。たとえば、Firebase CLI がインストールされた POSIX シェルでは次のようにします。

```sh
firebase emulators:exec --project demo-vuefire --only firestore \
  "VUEFIRE_EMULATORS=true npm run build"
```

このコマンドは、ビルドの後にエミュレーターを停止します。実行中のサーバーをテストするには、ビルドとテストのスクリプトをまとめて `emulators:exec` の中で実行してください。有効になるのは、文字列が厳密に `true` の場合だけです。明示的な `emulators: false` が優先されます。デプロイする前に、フラグなしで再度ビルドしてください。

ポートの上書きについては[環境変数](./environment-variables.md#Debugging-utilities)を、ローカル開発については [App Check](./app-check.md#Debug-Tokens) を参照してください。
