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

### 选择 Firestore 数据库 %{#Choose-a-Firestore-database}%

在 Nuxt VueFire 1.3 中，`useFirestore()` 返回 `(default)` 数据库。要使用命名数据库，请使用 `firebase@9.23.0` 或更高版本，从 `firebase/firestore` 导入 `getFirestore`，然后调用 `getFirestore(useFirebaseApp(), 'archive')`。如果使用模拟器，请在读写数据之前连接该实例。

<!-- next -->
在 `main` 分支（尚未发布，计划随 Nuxt VueFire 1.4 和 VueFire 3.5 发布）上，你可以在 `nuxt.config.ts` 中设置 `vuefire.firestore.databaseId`，让服务端和浏览器都使用 `archive`。

```ts
export default defineNuxtConfig({
  modules: ['nuxt-vuefire'],
  vuefire: {
    config: { apiKey: '...', projectId: '...', appId: '...' },
    firestore: { databaseId: 'archive' },
  },
})
```

在组件的 setup 中，无论是通过 Nuxt 自动导入还是从 `vuefire` 直接导入，`useFirestore()` 现在都会返回 `archive`。传入 `databaseId` 即可为单次调用选择其他数据库。

```ts
const archive = useFirestore()
const reports = useFirestore({ databaseId: 'reports' })
const primary = useFirestore({ databaseId: '(default)' })
```

此设置仅适用于 Nuxt VueFire 初始化的 Firebase 应用。`useFirestore('shop')` 仍然选择名为 `shop` 的应用。直接调用 Firebase SDK 时，默认行为保持不变。

在服务端的 `app:rendered` 钩子中，`state.f` 包含 `archive` 和 `(default)` 的键。如果两者存在同名键，读取时会返回 `archive` 的值。`delete state.f.profile` 会从两个缓存中删除该键。

如果两个缓存都包含 `profile`，`delete state.f.profile.secret` 只会修改 `archive` 中的对象。请在 `state.databases` 中的每个相关缓存里分别删除嵌套字段。服务端视图 `state.f` 不支持 `Object.defineProperty` 或 `Object.freeze`。

在已注册的状态对象上执行 `delete state.f` 会从 `payload.vuefire` 中移除 VueFire 的所有 Firestore 缓存，包括 `reports` 的缓存。应用在 `useState` 等其他位置保存的副本需要单独过滤。仅从普通副本中删除 `f` 不会产生此效果。如果要替换状态对象，请先用 `nuxtApp.payload.vuefire = useSSRInitialState(replacement, firebaseApp, nuxtApp.vueApp)` 注册新对象，再删除 `nuxtApp.payload.vuefire.f`。

要单独过滤某个数据库，请修改 `state.databases` 中对应的缓存。以下服务端插件会从所有缓存中删除指定的键。

```js
export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.hook('app:rendered', () => {
    const state = nuxtApp.payload.vuefire
    const caches = state.databases ? Object.values(state.databases) : [state.f]
    for (const cache of caches) delete cache.profile
  })
})
```

配置 `databaseId` 并启用 [Firestore 模拟器](./emulators.md)后，Nuxt 会在启动时连接 `(default)`。包括 `archive` 在内的每个命名数据库，只有在首次通过 `useFirestore()` 选中时才会连接。如果先使用 `getFirestore(app, 'archive')`，请在读写之前对该实例调用 `connectFirestoreEmulator()`。其他 Firebase 应用需要手动连接。
<!-- end -->

### Nuxt 载荷中的 Firestore 数据 %{#Firestore-payloads}%

**从 `nuxt-vuefire` 1.3 开始**，如果应用只使用 Auth，可以在 `vuefire` 下设置 `firestorePayload: false`，避免 Firestore 载荷处理程序将 Firestore 引入客户端构建产物。

如果 Nuxt 载荷可能包含 `Timestamp`、`GeoPoint` 或 `Bytes` 等 Firestore 类型的值，即使它们只在服务端生成，也请保留默认值 `true`。两种设置都会保留不可枚举的文档 ID。其他导入仍可能将 Firestore 引入构建产物。

## 自动导入 %{#Auto-imports}%

在启用了自动导入的 Nuxt 应用中，可以直接在组件 setup 中使用下列函数。`collection`、`doc` 和 `signOut` 等 Firebase SDK 函数则需要从对应的 Firebase 包中导入。

| 服务 | 可用的函数 |
| --- | --- |
| Firebase 应用 | `useFirebaseApp()` |
| Firestore | `useFirestore()`、`useCollection()`、`useDocument()`、`useCollectionMap()`（尚未发布，计划随 Nuxt VueFire 1.4 和 VueFire 3.5 发布） |
| Realtime Database | `useDatabase()`、`useDatabaseList()`、`useDatabaseObject()` |
| Cloud Storage | `useFirebaseStorage()`、`useStorageFile()`、`useStorageFileUrl()`、`useStorageFileMetadata()` |
| 身份验证（启用时） | `useFirebaseAuth()`、`useCurrentUser()`、`getCurrentUser()` |

<!-- next -->

在 `main` 分支上（尚未发布，计划在 VueFire 3.5 中提供），还可以使用 `useStorageList()`。

<!-- end -->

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
