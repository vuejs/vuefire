---
description: Vue の Composition API と Options API で使う、Firestore と Realtime Database のバインディングのデフォルトオプションを設定します。
---

# Firestore と Database のグローバルオプション %{#Firestore-and-Database-global-Options}%

デフォルト値は、バインディングを作成する前に設定してください。この設定は Composition API と Options API の両方に影響します。異なる挙動が必要なコンポーネントが 1 つだけなら、個々のバインディングのオプションを変更してください。SSR アプリでは、共有するデフォルト値を現在のユーザーに依存させないでください。

## カスタムの `serialize`/`converter` %{#Custom-serialize-converter}%

デフォルトでは、VueFire はドキュメント ID またはデータベースのキーを列挙不可の `id` として追加します。スプレッド構文ではこの新しいプロパティは省略されます。保存済みのオブジェクトに列挙可能な `id` がある場合、VueFire は値を置き換え、スプレッド構文でも `id` が残ります。Realtime Database のプリミティブ値では `{ $value, id }` の両方のフィールドが残ります。書き戻すフィールドを明示的に選択してください。

以下の例では、`id` を保持するために、返されたオブジェクトに表示用のラベルを直接追加しています。

<FirebaseExample>

```js
import { databaseDefaultSerializer, globalDatabaseOptions } from 'vuefire'

globalDatabaseOptions.serialize = (snapshot) => {
  const data = databaseDefaultSerializer(snapshot)
  if (data) data.label = data.text ?? snapshot.key
  return data
}
```

```js
import { firestoreDefaultConverter, globalFirestoreOptions } from 'vuefire'

globalFirestoreOptions.converter = {
  toFirestore: firestoreDefaultConverter.toFirestore,
  fromFirestore(snapshot, options) {
    const data = firestoreDefaultConverter.fromFirestore(snapshot, options)
    if (data) data.label = data.text ?? snapshot.id
    return data
  },
}
```

</FirebaseExample>

追加したラベルは表示用です。[変更を書き込む](./writing-data.md)ときは、保存するつもりのフィールドだけを送信してください。

クライアントでスナップショットのメタデータを参照するには、Firestore コンバーターで列挙不可のフィールドを追加します。スプレッド構文でコピーしてもこのフィールドは含まれず、デフォルトのコンバーターも変更されません。

ドキュメントで既に `$meta` を使用している場合は、メタデータに別の名前を付けてください。この例では既存のフィールドを保持します。

```js
import { collection } from 'firebase/firestore'
import { firestoreDefaultConverter, useCollection, useFirestore } from 'vuefire'

const converter = {
  toFirestore: firestoreDefaultConverter.toFirestore,
  fromFirestore(snapshot, options) {
    const data = firestoreDefaultConverter.fromFirestore(snapshot, options)
    if (data && !Object.prototype.hasOwnProperty.call(data, '$meta')) {
      Object.defineProperty(data, '$meta', {
        value: snapshot.metadata,
        configurable: true,
        enumerable: false,
      })
    }
    return data
  },
}

const source = collection(useFirestore(), 'todos').withConverter(converter)
const todos = useCollection(source)
```

コレクションのリスナーはメタデータだけの変更を通知しません。サーバーがローカルの書き込みを確認した後も、ドキュメントのデータが次に変わるまで `$meta.hasPendingWrites` が `true` のままになることがあります。
