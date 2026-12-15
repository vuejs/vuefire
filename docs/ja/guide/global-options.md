---
description: Vue の Composition API と Options API で使う、Firestore と Realtime Database のバインディングのデフォルトオプションを設定します。
---

# Firestore と Database のグローバルオプション %{#Firestore-and-Database-global-Options}%

デフォルト値は、バインディングを作成する前に設定してください。この設定は Composition API と Options API の両方に影響します。異なる挙動が必要なコンポーネントが 1 つだけなら、個々のバインディングのオプションを変更してください。SSR アプリでは、共有するデフォルト値を現在のユーザーに依存させないでください。

## カスタムの `serialize`/`converter` %{#Custom-serialize-converter}%

VueFire がレコードを識別できるように、元の `id` を残してください。デフォルトでは、Firestore のドキュメントと Realtime Database のオブジェクトは列挙不可の `id` を持つため、オブジェクトをスプレッドすると `id` は失われます。Realtime Database のプリミティブ値の場合、シリアライザーは `{ $value, id }` を返すので、スプレッドしても両方のプロパティが残ります。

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
