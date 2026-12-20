---
description: 在 nuxt.config.ts 中配置 Nuxt VueFire 模块，并选择要为应用启用哪些 Firebase 功能。
---

# 模块配置 %{#Module-configuration}%

在 `nuxt.config.ts` 中注册一次 `nuxt-vuefire` 即可。把 Firebase Web 应用的设置放在 `vuefire.config` 下，并把你需要的功能放在它旁边。如果你正在新建项目，请[先安装相关的包](./getting-started.md#Installation)。

```ts
export default defineNuxtConfig({
  modules: ['nuxt-vuefire'],
  vuefire: {
    config: {
      apiKey: '...',
      authDomain: '...',
      projectId: '...',
      appId: '...',
      databaseURL: '...',
      storageBucket: '...',
    },
    auth: true,
  },
})
```

从你的 Firebase Web 应用中复制这些值。如果不使用对应的服务，可以省略 `databaseURL` 和 `storageBucket`。该模块会把 `config` 暴露给浏览器，因此请把服务账号凭据保留在服务器上。

## 选择你需要的功能 %{#Choose-the-features-you-need}%

| 选项 | 使用场景 |
| --- | --- |
| `config` | 必填。模块会把这个对象传给 `initializeApp()`。 |
| `auth` | 设为 `true` 启用[身份验证](./auth.md)，默认为 `false`。在 SSR 期间识别用户需要 Admin 凭据或模拟器。 |
| `auth.sessionCookie` | 通过 Auth 选项对象启用[已登录状态下的 SSR](./auth.md#Session-Cookie)。默认禁用。 |
| `appCheck` | 设置[提供方和网站密钥](./app-check.md)以初始化 App Check。 |
| `emulators` | 在开发环境中[自动发现正在运行的模拟器](./emulators.md)。设置为 `false` 可以关闭此功能。 |
| `useRole` | 使用[运行时服务账号](./environment-variables.md#Admin-SDK)启用服务端插件。默认为 `false`。 |
| `admin.options` | 向 Admin SDK 传入仅限服务端的初始化选项，例如 `projectId`。凭据需要单独配置。 |

完整的类型签名请参阅[模块选项类型](/api/nuxt-vuefire/interfaces/VueFireNuxtModuleOptions.md)。修改模块选项后，请重启 Nuxt。

### Nuxt 载荷中的 Firestore 数据 %{#Firestore-payloads}%

<!-- stable -->
使用 `nuxt-vuefire` 1.2 时，请保留上面的配置。模块始终会包含处理载荷中 Firestore 数据的代码。
<!-- end -->

<!-- next -->
**从 `nuxt-vuefire` 1.3（尚未发布）开始**，如果应用只使用 Auth，可以在 `vuefire` 下设置 `firestorePayload: false`，避免这些处理程序将 Firestore 引入客户端构建产物。

如果 Nuxt 载荷可能包含 `Timestamp`、`GeoPoint` 或 `Bytes` 等 Firestore 类型的值，即使它们只在服务端生成，也请保留默认值 `true`。两种设置都会保留不可枚举的文档 ID。其他导入仍可能将 Firestore 引入构建产物。
<!-- end -->

## 自动导入 %{#Auto-imports}%

在启用了自动导入的 Nuxt 应用中，可以直接在组件 setup 中使用下列函数。`collection`、`doc` 和 `signOut` 等 Firebase SDK 函数则需要从对应的 Firebase 包中导入。

| 服务 | 可用的函数 |
| --- | --- |
| Firebase 应用 | `useFirebaseApp()` |
| Firestore | `useFirestore()`、`useCollection()`、`useDocument()` |
| Realtime Database | `useDatabase()`、`useDatabaseList()`、`useDatabaseObject()` |
| Cloud Storage | `useFirebaseStorage()`、`useStorageFile()`、`useStorageFileUrl()`、`useStorageFileMetadata()` |
| 身份验证（启用时） | `useFirebaseAuth()`、`useCurrentUser()`、`getCurrentUser()` |

如需显式导入，请从 `#imports` 导入 Nuxt 的封装函数。在 SSR 期间，用户辅助函数会借助当前的 Nuxt 应用找到正确的请求。

```vue
<script setup>
import { useFirebaseApp } from '#imports'

const projectId = useFirebaseApp().options.projectId
</script>

<template>
  <p>Connected to {{ projectId }}</p>
</template>
```

## 添加其他 Firebase 服务 %{#Add-another-Firebase-service}%

请使用 `useFirebaseApp()` 返回的已初始化应用。对于仅限浏览器的 SDK，请创建一个[用于 Analytics 的客户端插件](/zh/guide/other-firebase-services.md#Nuxt)。你不需要再次调用 `initializeApp()` 或 `app.use(VueFire)`。
