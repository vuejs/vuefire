---
description: 从 VueFire 3.3 升级到 3.4，并检查现有绑定中的请求状态、具名 Firebase 应用和权限错误。
---

# 升级到 VueFire 3.4 %{#Upgrade-to-VueFire-3-3}%

在 Vue 应用中安装 VueFire 3.4。如果你已在使用受支持的 Firebase SDK 版本，可以继续使用。

```sh
npm install vuefire@3.4.0
```

对于 Nuxt，请[同时升级这两个包](/zh/nuxt/upgrading.md)。从 VueFire 2 升级？请先阅读[迁移指南](/zh/cookbook/migration-v2-v3.md)。

- 如果在 Vue 2.7 或 3.2 中使用[选项式 API](./getting-started.md#Options-API) 绑定数据库，请升级到 VueFire 3.4。
- 在客户端，Firestore 拒绝访问后，在同一 Firestore 实例中[再次绑定同一文档或查询](./realtime-data.md#Subscription-state)时，VueFire 会等待服务器确认。请在离线时测试加载和错误状态。
- 从 VueFire 3.4 开始，访问被拒绝时，通过选项式 API 绑定的实时数据库列表会重置为 `[]`，而非 `null`。
- 如果使用 Vite 并通过 `devalue` 序列化 Firestore 数据，可以添加 [`VueFireVite()`](./ssr.md#Smaller-Firestore-client-bundles)，在生产环境的客户端构建中移除未使用的 Firestore 导出。
- 要删除已上传的文件，请调用其绑定上的 [`deleteObject()`](./storage.md#Deleting-a-file)。

如果从 VueFire 3.2 升级，请一并检查以下变更。

## 检查服务端渲染 %{#Check-server-rendering}%

组件 setup 和 `app.runWithContext()` 已经提供了一个 Vue 应用。在这些上下文之外，请显式传入当前请求的 Vue 应用。当多个 Vue 应用共享同一个 Firebase 应用时，这一点尤为重要。

```ts
import { usePendingPromises, useSSRInitialState } from 'vuefire'

// 渲染请求之前
const state = useSSRInitialState(undefined, firebaseApp, app)

// 在组件之外注册完所有绑定之后
await usePendingPromises(firebaseApp, app)
```

对于在 Vue 上下文之外使用的服务端 Auth 辅助函数，请使用 `useCurrentUser(undefined, app)` 或 `await getCurrentUser(undefined, app)`。请参阅[请求隔离](./ssr.md#Request-isolation-in-VueFire-3-3)。

在使用 SSR 或具名 Firebase 应用的 Vue 2.7 项目中，请在每个根应用上调用 `VueFire(app, { firebaseApp })`。请参阅 [Vue 2 配置](./getting-started.md#Vue-2)。

## 检查组件中的变化 %{#Check-changes-in-your-components}%

- **读取权限**：当读取被拒绝时，Firestore 集合和 `useDatabaseList()` 会重置为 `[]`。文档、对象、Storage URL 和元数据会变为 `null`。在显示空状态之前，请先[处理读取失败](/zh/cookbook/loading-state.md)。
- **具名 Firebase 应用**：向 `useFirebaseApp`、`useFirestore`、`useDatabase` 或 `useFirebaseStorage` 传入名称时，会精确选中该应用，在组件中也是如此。名称不存在时会抛出错误。省略该参数即可使用已安装的应用。
- **Firestore 转换器**：VueFire 会保留嵌套的类实例，并且不会遍历其中的引用。如果字段中包含你希望 VueFire 跟随的引用，请返回普通对象。
- **App Check**：生产构建会忽略 debug 选项。在强制启用 App Check 之前，请先验证已部署的提供方。

## 检查服务器凭据 %{#Check-server-credentials}%

这些变化会影响在你的服务器上运行的 `vuefire/server`。

- **会话撤销**：`decodeSessionCookie()` 默认会检查会话是否已被撤销。这需要读取 Firebase Auth 用户的权限，并且每个有效会话都会多发出一次请求。传入 `false` 作为第三个参数可以跳过这项检查，这样已撤销的会话在过期之前仍然有效。
- **凭据顺序** — `ensureAdminApp()` 优先检查 `GOOGLE_APPLICATION_CREDENTIALS`，即使它指向文件路径。只有未设置此变量时，`FIREBASE_PRIVATE_KEY` 才优先于 Firebase 平台服务账号。要使用平台凭据，请取消设置这两个变量。
- **错误信息**：在初始化 Admin SDK 或创建 App Check 令牌时抛出的错误，不再包含原始的 SDK 错误信息和错误代码。请查看服务器日志和配置，而不要依赖匹配这些信息。

完整的变更请参阅 [3.4.0 更新日志](https://github.com/vuejs/vuefire/blob/v3.4.0/CHANGELOG.md)。
