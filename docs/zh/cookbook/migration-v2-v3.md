---
description: 将 VueFire 2 的绑定迁移到 VueFire 3，并更新现有的 Vue 组件以使用模块化 Firebase SDK。
---

# 升级到 VueFire v3 %{#Upgrading-to-VueFire-v3}%

VueFire v2 和 VueFire v3 有很多共同之处，但在两者之间，Vue.js 生态迎来了一项重大改进：组合式 API。除此之外，Firebase SDK 本身也有了很大的发展。VueFire v3 基于组合式 API 构建，提供了一种在 Vue.js 中使用 Firebase 的惯用方式，并且**同时支持 Vue 2 和 Vue 3**。这意味着，如果你仍在使用 Vue 2，只要**使用的是 Vue 2.7**，就可以升级到 VueFire v3，并使用组合式 API 或选项式 API。它还依赖于新的 Firebase SDK v9，该版本提供了模块化的 API，能够大幅减小应用最终的体积。

因此，升级到 VueFire v3 需要满足以下要求：

- 使用 Vue 2.7 或更高版本
- 使用 Firebase SDK v9 或更高版本

## 通用建议 %{#General-recommendations}%

VueFire 3 引入了比选项式 API 更灵活、更强大的组合式 API。不过，它让现有的选项式 API 尽可能与 v2 中的版本保持一致。在内部，选项式 API 是作为组合式 API 的一层封装实现的。

迁移到 VueFire 3 时，请将 `$rtdbBind()` 和 `$rtdbUnbind()` 分别替换为 `$databaseBind()` 和 `$databaseUnbind()`。

## 废弃项 %{#Deprecations}%

`firestorePlugin` 和 `rtdbPlugin` 现已废弃，取而代之的是*模块*。它们目前仍然可用，但会在下一个主版本中移除。你应该改用 `VueFire`、`VueFireFirestoreOptionsAPI` 和 `VueFireDatabaseOptionsAPI`：

```ts
import { createApp } from 'vue'
import {
  VueFire,
  VueFireFirestoreOptionsAPI,
  VueFireDatabaseOptionsAPI,
} from 'vuefire'
import { firebaseApp } from './firebase'

const app = createApp({})
app.use(VueFire, {
  firebaseApp,
  modules: [
    VueFireFirestoreOptionsAPI(),
    VueFireDatabaseOptionsAPI(),
  ],
})
```

## 破坏性变更 %{#Breaking-changes}%

### 移除 Firestore 的 `serialize` 选项 %{#Removal-of-serialize-option-for-Firestore}%

Firestore 原生支持与 `serialize` 选项等效的功能：[Firestore 数据转换器](https://firebase.google.com/docs/firestore/query-data/get-data#custom_objects)。你可以用它把数据转换为类的实例。这是在 VueFire 中使用 Firestore 的推荐方式，**并且能让代码类型安全**。

对于**选项式 API** 的绑定，请用 `VueFireFirestoreOptionsAPI()` 的 `converter` 选项替代 `serialize`。如需为组合式 API 和选项式 API 设置相同的默认值，请使用 [`globalFirestoreOptions.converter`](../guide/global-options.md)。

```ts
import { createApp } from 'vue'
import {
  VueFire,
  VueFireFirestoreOptionsAPI,
  firestoreDefaultConverter,
} from 'vuefire'
import { firebaseApp } from './firebase'

const app = createApp({})
app.use(VueFire, {
  firebaseApp,
  modules: [
    VueFireFirestoreOptionsAPI({
      converter: {
        toFirestore: firestoreDefaultConverter.toFirestore,
        fromFirestore(snapshot, options) {
          const data = firestoreDefaultConverter.fromFirestore(snapshot, options)
          if (data) data.label = data.text ?? snapshot.id
          return data
        },
      },
    }),
  ],
})
```

与它的前身 `serialize` 一样，默认的转换器会为你的数据添加 `id` 属性。自定义转换器会替换它，因此请导入 `firestoreDefaultConverter` 并复用它，以保留 `id`。

如果你之前是在调用 `$bind()` 时局部使用它的，现在应该在数据源上使用 `.withConverter()` 方法。你可以复用默认的转换器并扩展它：

```ts
import { firestoreDefaultConverter } from 'vuefire'

const usersRef = collection(db, 'users').withConverter({
  // 你可以直接使用默认的转换器
  toFirestore: firestoreDefaultConverter.toFirestore,
  fromFirestore: (snapshot, options) => {
    // 或者复用并扩展它
    const data = firestoreDefaultConverter.fromFirestore(snapshot, options)
    return new User(data)
  }
})
```

### 将 `$bind` 重命名为 `$firestoreBind` %{#Rename-bind-to-firestoreBind}%

`$bind` 方法现在更名为 `$firestoreBind`，以避免与其他库发生冲突。同样地，`$unbind` 现在更名为 `$firestoreUnbind`。

### 将 `$rtdbBind` 重命名为 `$databaseBind` %{#Rename-rtdbBind-to-databaseBind}%

`$rtdbBind` 方法现在更名为 `$databaseBind`，以便采用与 Firebase SDK 一致的命名。同样地，`$rtdbUnbind` 现在更名为 `$databaseUnbind`。

### `reset` 和 `wait` 的默认值变更 %{#Default-changes-to-reset-and-wait}%

`reset` 的默认值现在是 `false`，`wait` 的默认值现在是 `true`。这应当被视为一项改进，因为在首次从 Firebase 获取数据期间，它可以让你更轻松地加载新的*文档*或*集合*，而不会影响视图。如果你希望保留旧的行为，可以全局强制设置这些选项：

```ts
app.use(VueFire, {
  firebaseApp,
  modules: [
    VueFireFirestoreOptionsAPI({
      // 与 vuefire v2 的行为相同
      reset: true,
      wait: false,
    }),
    VueFireDatabaseOptionsAPI({
      // 与 vuefire v2 的行为相同
      reset: true,
      wait: false,
    }),
  ]
})
```

## Vuexfire %{#Vuexfire}%

::: tip 提示
如果你使用的是 [Pinia](https://pinia.vuejs.org/)，请务必改为查看 [Pinia 指南](./subscriptions-external.md#Pinia)。
:::

从 VueFire 3 开始，Vuexfire 没有完全对应的替代品。这是因为 Pinia 已经成为 Vue 事实上的新状态管理方案。

关于如何将 VueFire 与 Vuex 搭配使用，请参阅[这篇指南](./vuex.md)。
