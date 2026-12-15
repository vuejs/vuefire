---
description: 为 Vue 组合式 API 和选项式 API 设置 Firestore 与 Realtime Database 绑定的默认选项。
---

# Firestore 与 Database 全局选项 %{#Firestore-and-Database-global-Options}%

请在创建绑定之前设置默认值。它们会同时影响组合式 API 和选项式 API。如果只有某一个组件需要不同的行为，请修改该绑定自身的选项。在 SSR 应用中，请让共享的默认值与当前用户无关。

## 自定义 `serialize`/`converter` %{#Custom-serialize-converter}%

请保留原始的 `id`，以便 VueFire 识别记录。默认情况下，Firestore 文档和 Realtime Database 对象带有一个不可枚举的 `id`，因此展开对象时它会丢失。对于 Realtime Database 中的原始值，序列化器会返回 `{ $value, id }`，展开时两个属性都会保留。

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
