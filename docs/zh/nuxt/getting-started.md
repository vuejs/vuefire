---
description: 安装 nuxt-vuefire、配置 Firebase，并在 Nuxt 页面中使用 Firestore 或 Realtime Database 渲染实时的待办事项列表。
---

# 在 Nuxt 中快速开始 %{#Getting-Started-with-Nuxt}%

Nuxt 模块会初始化 Firebase、注册 VueFire，并自动导入 VueFire 的组合式函数。如果你使用的是不带 Nuxt 的 Vue，请按照 [Vue 配置指南](/zh/guide/getting-started.md)操作。

刚接触 Firebase？可以用一个演示项目[试试模拟器](./emulators.md)。正在更新现有应用？请按照 [1.2 升级检查清单](./upgrading.md)操作。

## 安装 %{#Installation}%

请使用 **Nuxt 3.6.2 或更高版本**（包括 Nuxt 4）。

<!-- stable -->
已发布的 `nuxt-vuefire@1.2.0` 声明的最低版本是 Nuxt 3.1.0，因此请直接检查你的 Nuxt 版本。
<!-- end -->

请安装 **Node.js 22 或更高版本**，并检查所用 Nuxt 版本对 Node.js 的要求。

如果 Nuxt 版本低于已安装模块声明的最低版本，Nuxt 会禁用 VueFire 并显示 “Module `vuefire` is disabled”。此时，`import { useCurrentUser } from '#imports'` 等显式导入可能导致构建失败。

<!-- stable -->
在你的 Nuxt 项目中安装该模块，以及 VueFire 和 Firebase JS SDK。

::: code-group 安装

```sh [pnpm]
pnpm add firebase vuefire nuxt-vuefire
```

```sh [yarn]
yarn add firebase vuefire nuxt-vuefire
```

```sh [npm]
npm install firebase vuefire nuxt-vuefire
```

:::
<!-- end -->

<!-- next -->
要试用 **Nuxt VueFire 1.3（尚未发布）**，请先[打包 VueFire](../guide/getting-started.md#Installation)，然后在同一仓库中构建 Nuxt 模块。

```sh
pnpm -C packages/nuxt run build
pnpm -C packages/nuxt pack
```

在 Nuxt 项目中，将两个示例路径替换为生成的压缩包的路径。

```sh
npm install firebase ./vuefire.tgz ./nuxt-vuefire.tgz
```
<!-- end -->

如果使用[服务端渲染](./ssr.md)（默认启用），还需要安装 Admin SDK 及其对等依赖。如果你设置了 `ssr: false`，可以跳过这一步。

::: code-group 安装

```sh [pnpm]
pnpm install firebase-admin firebase-functions @firebase/app-types
```

```sh [yarn]
yarn add firebase-admin firebase-functions @firebase/app-types
```

```sh [npm]
npm install firebase-admin firebase-functions @firebase/app-types
```

:::

Nuxt VueFire 需要 VueFire 3.3 或更高版本。它支持 `firebase` `^9.0.0 || ^10.0.0 || ^11.1.0 || ^12.0.0 || ^13.0.0` 和 `firebase-admin` `^11.3.0 || ^12.2.0 || ^13.0.1 || ^14.0.0`。

## 配置 %{#Configuration}%

[在 Firebase 中注册一个 Web 应用](https://firebase.google.com/docs/web/setup#register-app)。将 `nuxt-vuefire` 添加到 `nuxt.config.ts` 的 `modules` 中，并用你的 Web 应用配置替换 `vuefire.config` 中的示例值。不要把 Admin SDK 凭据放在这份公开配置中。

```ts
export default defineNuxtConfig({
  modules: ['nuxt-vuefire'],
  vuefire: {
    config: {
      apiKey: '...',
      authDomain: '...',
      projectId: '...',
      appId: '...',
    },
  },
})
```

### 监听 Firestore 集合 %{#Listen-to-a-Firestore-collection}%

[创建一个 Firestore 数据库](https://firebase.google.com/docs/firestore/quickstart)，并在 `todos` 集合中添加一个文档。将它的 `text` 字段设置为字符串 `Buy milk`。确保你的应用有读取该集合的权限。

在新建的 Nuxt 应用中，用下面这个组件替换 `app/app.vue`（在 Nuxt 3 中为 `app.vue`）中的欢迎页面。

<!--@include: ../../../README.md#firestore-todos-->

运行 `npm run dev` 并打开应用。在 Firebase 控制台中把 **Buy milk** 改为 **Buy oat milk**，列表应该会在不刷新页面的情况下更新。

### 改用 Realtime Database %{#Use-Realtime-Database-instead}%

将 `databaseURL` 添加到 `vuefire.config` 中，然后参考 [Realtime Database 示例](./realtime-data.md#Read-a-Realtime-Database-list)。你可以在同一个应用中同时使用两种数据库。

## 服务端功能 %{#Server-features}%

### 配置 Admin SDK %{#Configuring-the-Admin-SDK}%

要在 SSR 期间识别用户，请配置 Admin SDK 凭据或运行[模拟器](./emulators.md)。

<!-- stable -->
使用 `nuxt-vuefire@1.2.0` 时，只要同时开启 SSR 和 `auth`，就需要凭据或模拟器。
<!-- end -->

<!-- next -->
在 `nuxt-vuefire` 1.3（尚未发布）中，如果两者都没有，服务端会以匿名方式渲染，用户仍可在浏览器中登录。
<!-- end -->

在 Firebase App Hosting 上，将 `vuefire.useRole` 设置为 `true`，即可使用运行时服务账号启用服务端插件。不要设置 `GOOGLE_APPLICATION_CREDENTIALS`，以便使用应用默认凭据。该选项不会为账号授予任何权限。

```ts
export default defineNuxtConfig({
  vuefire: {
    useRole: true,
    auth: { enabled: true, sessionCookie: true },
    // 在这里保留你的 Firebase 配置。
  },
})
```

在本地开发时，请[运行模拟器](./emulators.md)或[提供服务器凭据](./environment-variables.md#Admin-SDK)。不要把凭据放在公开的 Web 应用配置中。

### 其他配置 %{#Additional-configuration}%

启用 [Auth](./auth.md) 来跟踪登录状态，启用 [App Check](./app-check.md) 来证明请求的可信性。[配置参考](./configuration.md)说明了哪些设置作用于浏览器，哪些需要服务器。

## 自动导入 %{#Auto-imports}%

Nuxt 会自动导入 `useFirestore()` 和 `useCollection()`，因此你可以省略上面示例中从 `vuefire` 的导入，但要保留从 `firebase/firestore` 导入的 `collection`。

请参阅[所有自动导入](./configuration.md#Auto-imports)，其中包括 Nuxt 中能够感知请求的用户辅助函数。

## 下一步 %{#Next-steps}%

- [筛选和添加待办事项](./realtime-data.md)，或者[上传文件](./storage.md)。
- [保护账号页面](./auth.md#Protect-a-route)，并[在服务端渲染它](./ssr.md)。
- [准备部署](./deployment.md)，并[检查环境变量](./environment-variables.md)。

如需完整示例，可以试试 [Spark 方案入门项目](https://github.com/posva/nuxt--vuefire-example-spark-plan)或 [Blaze 方案入门项目](https://github.com/posva/nuxt--vuefire-example-blaze-plan)。
