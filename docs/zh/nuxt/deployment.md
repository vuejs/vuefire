---
description: 为你的 Nuxt 应用选择静态托管或服务器部署，并为部署环境配置 Firebase 访问。
---

# 部署 Nuxt 应用 %{#Deploy-a-Nuxt-app}%

根据每个页面在什么时候需要 Firebase 数据来选择部署方式。静态托管适用于公开页面以及在浏览器端访问 Firebase 的场景。个性化的服务端渲染和 `/api/__session` 则需要一个运行中的 Nuxt 服务器。

| 你的需求 | 从哪里开始 |
| --- | --- |
| 在构建时生成的公开页面 | [静态托管](#Static-hosting) |
| 在浏览器中读取 Firebase 的单页应用 | [纯客户端部署](#Client-only-app) |
| 为每位访问者返回不同的初始响应 | [服务器部署](#Server-deployment) |
| 在同一个应用中同时包含公开页面和私有页面 | [路由规则](#Route-Rules) |

<a id="Spark-plan"></a>

## 静态托管 %{#Static-hosting}%

生成应用，并让你的托管服务指向 `.output/public`。

```sh
npx nuxt generate
```

预渲染的页面包含构建期间可用的数据，因此请只将其用于公开内容。浏览器激活页面之后，VueFire 就可以监听后续的变更。

对于 [Firebase Hosting](https://firebase.google.com/docs/hosting/quickstart)，请在 `firebase.json` 中配置公开目录。发布之前，请确认所选的项目和站点无误。如果只想部署 Hosting，请使用 `firebase deploy --only hosting`。请参阅 [Spark 方案示例](https://github.com/posva/nuxt--vuefire-example-spark-plan)。

### 纯客户端应用 %{#Client-only-app}%

在 `nuxt.config.ts` 中设置 `ssr: false`，然后运行 `npx nuxt generate`。将托管服务配置为对客户端路由返回 `index.html`，以便直接访问嵌套 URL 时也能正常工作。在纯静态托管上，请使用浏览器端的 Auth，而不要使用会话 cookie。

<a id="Blaze-plan"></a>

## 服务器部署 %{#Server-deployment}%

对于 [Node 服务器](https://nuxt.com/docs/4.x/getting-started/deployment)，请使用 Node.js 22 或更高版本。在构建之前配置好[环境变量](./environment-variables.md)。使用默认的 Node 预设时，可以在本地预览构建结果。

```sh
npm run build
node .output/server/index.mjs
```

在 **Firebase App Hosting** 上，请按照 [Nuxt 的 Firebase 部署指南](https://nuxt.com/deploy/firebase)操作。对于使用运行时服务账号的服务端插件，请设置 `vuefire.useRole: true`，并检查该账号的权限。请在部署后的源上测试[会话的创建](./auth.md#Check-the-session-endpoint)。

### 使用 Cloud Functions 的 Firebase Hosting %{#Firebase-Hosting-with-Cloud-Functions}%

如果你把服务器托管在 Cloud Functions 中，请使用 Firebase Nitro 预设，并将 Hosting 重写规则配置为指向你的函数。关于输出路径、区域和运行时，请按照 [Nuxt 预设说明](https://nuxt.com/deploy/firebase)操作。请参阅 [Blaze 方案示例](https://github.com/posva/nuxt--vuefire-example-blaze-plan)。

```sh
npx nuxt build --preset=firebase
```

### 自定义 Nitro 预设 %{#Custom-Nitro-Preset}%

如果你的项目提供了自定义的入口文件，请在 `nitro.preset` 中选择该预设，而不是传入 `--preset=firebase`。请检查导出的函数名称是否与 Hosting 重写规则一致。部署之前，请先构建并测试该预设。

## 路由规则 %{#Route-Rules}%

只有当每位访问者都应该看到相同的初始内容时，才对公开页面进行预渲染。个性化的路由应当保留在服务器上并进行会话验证，或者在浏览器中渲染。

```ts
export default defineNuxtConfig({
  routeRules: {
    '/about': { prerender: true },
    '/dashboard/**': { ssr: false },
  },
})
```

## 验证发布版本 %{#Verify-a-release}%

- 直接打开一个公开 URL，确认首个响应包含预期的内容。
- 登录并重新加载一个受保护的路由。检查经过身份验证的响应是否带有 `Cache-Control: private, no-store`，以及你的代理是否遵循了它。
- 退出登录后再次访问该路由。检查它是否会重定向，或者显示未登录状态下的内容。
- 确认使用的是预期的 Firebase 项目，并确保部署的构建中不包含模拟器地址或 App Check 调试令牌。
