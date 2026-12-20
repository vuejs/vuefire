---
description: 在 Vue 应用中安装 VueFire、注册 Firebase，并显示一个来自 Firestore 或 Realtime Database 的实时待办事项列表。
---

# 在 Vue 中快速开始 %{#Getting-Started-with-Vue}%

本指南会把一个 Vue 应用连接到 Firebase，并显示一个待办事项列表。**使用 Nuxt？** 请改为按照 [Nuxt 配置指南](/zh/nuxt/getting-started.md)操作。Nuxt 模块会为你注册 VueFire。

如果想在没有线上 Firebase 项目的情况下尝试这些示例，可以[启动本地模拟器](/zh/cookbook/prototyping.md)。

## 安装 %{#Installation}%

在你的 Vue 项目中安装 VueFire 和模块化的 Firebase JS SDK。VueFire 支持 Vue 2.7 和 Vue 3.2+，以及 Firebase 9–13。

<!-- stable -->
::: code-group 安装

```sh [pnpm]
pnpm i vuefire firebase
```

```sh [yarn]
yarn add vuefire firebase
```

```sh [npm]
npm i vuefire firebase
```

:::
<!-- end -->

<!-- next -->
要试用 **VueFire 3.4（尚未发布）**，请在本地克隆 [VueFire 仓库](https://github.com/vuejs/vuefire)，使用 Node.js 24 和 pnpm 运行以下命令。

```sh
pnpm install --frozen-lockfile
pnpm run build
pnpm pack
```

在 Vue 项目中，将示例路径替换为生成的压缩包的路径。

```sh
npm install firebase ./vuefire.tgz
```
<!-- end -->

## 用法 %{#Usage}%

### 配置 %{#Setup}%

[在你的 Firebase 项目中注册一个 Web 应用](https://firebase.google.com/docs/web/setup#register-app)。将它的 Firebase 配置对象复制到 `src/firebase.js` 中，替换下面的示例值。

```js
// src/firebase.js
import { initializeApp } from 'firebase/app'

export const firebaseApp = initializeApp({
  apiKey: '...',
  authDomain: '...',
  projectId: '...',
  appId: '...',
})
```

在 Vue 3 中，请在挂载应用之前注册 VueFire。如果你使用的是 Vue 2.7，请改为参考 [Vue 2 配置](#Vue-2)。

```js{3,4,7}
// src/main.js
import { createApp } from 'vue'
import { VueFire } from 'vuefire'
import { firebaseApp } from './firebase'
import App from './App.vue'

createApp(App).use(VueFire, { firebaseApp }).mount('#app')
```

现在你就可以在组件中调用 `useFirestore()` 或 `useDatabase()` 了。只有当应用需要时，才需要添加[身份验证](./auth.md)或 [App Check](./app-check.md) 模块。

#### Vue 2 %{#Vue-2}%

应用会直接导入 `vue-demi`，因此请将它安装为直接依赖。如果包管理器跳过了安装脚本，请在安装后运行 `npx vue-demi-switch 2.7`。

::: code-group

```sh [pnpm]
pnpm add vue-demi
```

```sh [yarn]
yarn add vue-demi
```

```sh [npm]
npm install vue-demi
```

:::

对于 Vue 2.7，请使用 `vue-demi` 中的 `createApp()`，并直接在返回的应用上调用 `VueFire`。在 Vue 2 中，`app.use()` 会委托给全局的 `Vue.use()`，从而丢失该应用自身的注入上下文。这可能导致具名的 Firebase 应用回退为默认应用。

```ts{1,7-8}
import { createApp, h } from 'vue-demi'
import { VueFire } from 'vuefire'
import App from './App.vue'
import { firebaseApp } from './firebase'

// Vue 2 会把提供的值共享给根实例的子组件。
const app = createApp({ render: () => h(App) })
VueFire(app, { firebaseApp })
app.mount('#app')
```

### 组合式 API %{#Composition-API}%

#### 集合/列表 %{#Collections-Lists}%

选择 [Cloud Firestore 或 Realtime Database](https://firebase.google.com/docs/database/rtdb-vs-firestore)。VueFire 两者都支持。使用代码上方的按钮可以切换示例。

- **Firestore** <FirestoreLogo height="24" style="display: inline; fill: currentColor;" /> — [创建一个数据库](https://firebase.google.com/docs/firestore/quickstart)，然后在 `todos` 集合中添加一个文档，其中包含一个名为 `text` 的字符串字段，值为 `Buy milk`。
- **Realtime Database** <RtdbLogo width="24" style="display: inline; fill: currentColor;" /> — [创建一个数据库](https://firebase.google.com/docs/database/web/start)，在 `src/firebase.js` 中加入它的 `databaseURL`，并将 `todos/first/text` 设置为 `Buy milk`。

确保你的应用有读取 `todos` 的权限。然后用对应数据库的示例替换 `src/App.vue` 的内容。

<FirebaseExample>

```vue
<script setup>
import { ref as dbRef } from 'firebase/database'
import { useDatabase, useDatabaseList } from 'vuefire'

const db = useDatabase()
const { data: todos, pending, error } = useDatabaseList(dbRef(db, 'todos'))
</script>

<template>
  <p v-if="error">
    Could not load todos. Check your connection and database read permissions.
  </p>
  <p v-else-if="pending">Loading todos…</p>
  <p v-else-if="!todos.length">No todos yet.</p>
  <ul v-else>
    <li v-for="todo in todos" :key="todo.id">{{ todo.text }}</li>
  </ul>
</template>
```

<!--@include: ../../../README.md#firestore-todos-->

</FirebaseExample>

运行你的应用，你应该会看到 **Buy milk**。在 Firebase 控制台中把文本改为 **Buy oat milk**，无需刷新页面即可看到列表随之更新。

如果列表一直为空，请[检查数据源和权限](./troubleshooting.md)。接下来，你可以[写入一条待办事项](./writing-data.md)或[筛选列表](./querying.md)。

这两个组合式函数都会返回一个只读的数组 ref。VueFire 会管理订阅，并在组件卸载时停止监听。写入数据请使用 Firebase SDK。

- [Firestore 文档](https://firebase.google.com/docs/firestore/manage-data/add-data)
- [Realtime Database 文档](https://firebase.google.com/docs/database/web/read-and-write)

#### 文档/对象 %{#Documents-Objects}%

同样地，你可以使用 `useDocument()`/`useDatabaseObject()` 组合式函数获取一个响应式的文档（Firestore）或对象（Realtime Database）：

<FirebaseExample>

```vue
<script setup>
import { useDatabase, useDatabaseObject } from 'vuefire'
import { ref as dbRef } from 'firebase/database'

const settings = useDatabaseObject(dbRef(useDatabase(), 'settings/some_id'))
</script>
```

```vue
<script setup>
import { useDocument, useFirestore } from 'vuefire'
import { doc } from 'firebase/firestore'

const settings = useDocument(doc(useFirestore(), 'settings', 'some_id'))
</script>
```

</FirebaseExample>

当文档或对象发生变化时，`settings` ref 会随之更新。

如果你想修改数据，应当使用 Firebase API（例如 `setDoc()`、`updateDoc()`、`set()` 等）来更新数据：

- [Firestore 文档](https://firebase.google.com/docs/firestore/manage-data/add-data)
- [Realtime Database 文档](https://firebase.google.com/docs/database/web/read-and-write)

### 选项式 API %{#Options-API}%

<!-- stable -->
使用 VueFire 3.3.0 时，下方的选项式 API 示例需要 Vue 3.3 或更高版本。在 Vue 2.7 或 Vue 3.2 中，请使用[组合式 API](#Composition-API) 绑定数据。
<!-- end -->

<!-- next -->
**VueFire 3.4（尚未发布）**

下方的选项式 API 配置示例使用 Vue 3。如果使用 [Vue 2.7](./getting-started.md#Vue-2)，请从 `vue-demi` 导入 `createApp`，并将数据库模块传给 `VueFire(app, options)`。
<!-- end -->

如果你更喜欢[选项式 API](./options-api-realtime-data.md)，请在注册 VueFire 时添加对应数据库的模块。

<FirebaseExample>

```js{2,9}
import { createApp } from 'vue'
import { VueFire, VueFireDatabaseOptionsAPI } from 'vuefire'
import { firebaseApp } from './firebase'
import App from './App.vue'

const app = createApp(App)
app.use(VueFire, {
  firebaseApp,
  modules: [VueFireDatabaseOptionsAPI()],
})
app.mount('#app')
```

```js{2,9}
import { createApp } from 'vue'
import { VueFire, VueFireFirestoreOptionsAPI } from 'vuefire'
import { firebaseApp } from './firebase'
import App from './App.vue'

const app = createApp(App)
app.use(VueFire, {
  firebaseApp,
  modules: [VueFireFirestoreOptionsAPI()],
})
app.mount('#app')
```

</FirebaseExample>

### 我应该使用哪种 API？ %{#Which-API-should-I-use-}%

我们推荐在新项目中使用组合式 API。它与 TypeScript 配合良好，并且不需要额外的 VueFire 模块。接下来请阅读[实时数据](./realtime-data.md)，了解如何绑定查询以及如何响应数据源中的变化。
