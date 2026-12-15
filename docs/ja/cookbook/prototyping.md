---
description: デモプロジェクトで Firestore と Realtime Database のエミュレーターを実行し、Vite を使った Vue 3 アプリを接続します。
---

# Vue で Firebase エミュレーターを使う %{#Use-Firebase-emulators-with-Vue}%

デモプロジェクトを使って、Firestore と Realtime Database をローカルで実行します。このレシピでは Vue 3 と Vite を使います。Nuxt の場合は、[エミュレーターの自動検出](/ja/nuxt/emulators.md)に従ってください。

## ローカルプロジェクトを開始する %{#Start-a-local-project}%

[Firebase CLI とエミュレーターの前提条件](https://firebase.google.com/docs/emulator-suite/install_and_configure)をインストールします。テスト用のディレクトリで `firebase init emulators` を実行し、Firestore、Realtime Database、Emulator UI を選択してください。テストで使うパスにテストユーザーがアクセスできるように、テスト用のルールを設定します。CLI と Vue アプリでは同じデモプロジェクト ID を使ってください。

```sh
firebase emulators:start --project demo-vuefire --only firestore,database
```

## SDK を接続する %{#Connect-the-SDK}%

[はじめに](/ja/guide/getting-started.md#Setup)の `src/firebase.js` の代わりに、このファイルを使います。このファイルはデモプロジェクトだけを対象にしています。ポートは CLI が出力したものに合わせてください。各エミュレーターへの接続は、最初のデータベース操作の前に 1 回だけ行います。

```js
import { initializeApp } from 'firebase/app'
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore'
import { connectDatabaseEmulator, getDatabase } from 'firebase/database'

export const firebaseApp = initializeApp({
  projectId: 'demo-vuefire',
  databaseURL: 'https://demo-vuefire-default-rtdb.firebaseio.com',
})

connectFirestoreEmulator(getFirestore(firebaseApp), '127.0.0.1', 8080)
connectDatabaseEmulator(getDatabase(firebaseApp), '127.0.0.1', 9000)
```

このレシピを既存のアプリに組み込む場合は、エミュレーターへの接続を開発専用のエントリーポイントに置いてください。ローカルのテスト用ルールを本番のプロジェクトにデプロイしてはいけません。

## 接続を確認する %{#Check-the-connection}%

2 つ目のターミナルで `npm run dev` を実行して Vue を起動します。[書き込みの例](/ja/guide/writing-data.md)を 2 つのタブで開きます。一方のタブで todo を追加し、もう一方のタブに表示されることを確認してください。Emulator UI で、レコードが想定どおりのデータベースにあることを確認します。ブラウザーが別のデバイスで動作している場合、ループバックアドレスはそのデバイス自身を指します。
