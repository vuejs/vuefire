---
description: 为 Vue 组合式 API 和选项式 API 设置 Firestore 与 Realtime Database 绑定的默认选项。
---

# Firestore 与 Database 全局选项 %{#Firestore-and-Database-global-Options}%

请在创建绑定之前设置默认值。它们会同时影响组合式 API 和选项式 API。如果只有某一个组件需要不同的行为，请修改该绑定自身的选项。在 SSR 应用中，请让共享的默认值与当前用户无关。

## 自定义 `serialize`/`converter` %{#Custom-serialize-converter}%

默认情况下，VueFire 会将文档 ID 或数据库键添加为不可枚举的 `id` 属性。展开对象时，这个新增属性会被省略。如果存储的对象已有可枚举的 `id`，VueFire 会覆盖它的值，展开后仍会保留该属性。对于实时数据库中的原始值，展开 `{ $value, id }` 会保留两个字段。请明确选择要写回的字段。

下面的示例直接在返回的对象上添加一个用于显示的标签，以保留其 `id`。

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

额外的标签仅用于显示。在[写入变更](./writing-data.md)时，只发送你打算存储的字段。

要在客户端访问快照元数据，可以在 Firestore 转换器中添加一个不可枚举的字段。这样，展开对象时会忽略该字段，默认转换器也保持不变。

如果文档已使用 `$meta`，请为元数据选择其他名称。此示例会保留已有字段。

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

集合监听器会忽略仅涉及元数据的更改。即使服务器已确认本地写入，`$meta.hasPendingWrites` 也可能一直为 `true`，直到文档数据再次发生变化。
