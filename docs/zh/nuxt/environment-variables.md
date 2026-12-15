---
description: 将公开的 Firebase Web 设置与服务器凭据分开，并为 Nuxt VueFire 配置环境变量。
---

# 环境变量 %{#Environment-variables}%

Nuxt VueFire 使用公开设置来初始化 Firebase Web 应用，并使用单独的服务端设置来配置 Admin SDK。部署时所用的变量请在托管平台上设置。启动构建好的服务器时，Nuxt 不会读取本地的 `.env` 文件。

## 公开的 Web 应用设置 %{#Public-web-app-settings}%

声明 Nuxt 需要覆盖的字段。下面的空字符串只是占位符。请在启动应用之前提供对应的值。

```ts
export default defineNuxtConfig({
  modules: ['nuxt-vuefire'],
  vuefire: {
    config: {
      apiKey: '',
      authDomain: '',
      projectId: '',
      appId: '',
    },
  },
})
```

```dotenv
NUXT_PUBLIC_VUEFIRE_CONFIG_API_KEY=your-web-api-key
NUXT_PUBLIC_VUEFIRE_CONFIG_AUTH_DOMAIN=your-project.firebaseapp.com
NUXT_PUBLIC_VUEFIRE_CONFIG_PROJECT_ID=your-project
NUXT_PUBLIC_VUEFIRE_CONFIG_APP_ID=your-web-app-id
```

Nuxt 会通过 `useRuntimeConfig().public.vuefire.config` 暴露这些值。对于生成的静态站点，请在构建时提供这些值，并在修改后重新生成站点。请参阅 [Nuxt 运行时配置](https://nuxt.com/docs/4.x/guide/going-further/runtime-config)。

## Admin SDK %{#Admin-SDK}%

对于 [SSR 会话](./auth.md#Session-Cookie)或[服务端 App Check](./app-check.md#Server-rendering)，模块会在初始化期间决定要包含哪些插件。请在构建时提供凭据路径，并确保正在运行的服务器可以访问该凭据；或者在 App Hosting 上配置运行时角色。仅仅在构建之后添加变量，并不能补上缺失的插件。

- **本地开发**：优先使用[模拟器](./emulators.md)。如果你需要服务账号，请让 `GOOGLE_APPLICATION_CREDENTIALS` 指向一个位于仓库之外的私有文件。模块会以 Nuxt 项目根目录为基准解析相对路径。
- **Firebase App Hosting**：设置 `vuefire.useRole: true`，并且不要设置 `GOOGLE_APPLICATION_CREDENTIALS`，以便使用应用默认凭据（Application Default Credentials）。运行时账号仍然需要拥有你所启用操作的权限。
- **其他托管平台**：使用挂载的凭据文件，或者通过托管平台的密钥管理器，将单行的服务账号 JSON 作为 `GOOGLE_APPLICATION_CREDENTIALS` 提供。内联 JSON 的优先级高于平台凭据。

```dotenv
GOOGLE_APPLICATION_CREDENTIALS=/path/to/private/service-account.json
```

切勿把服务账号数据放在 `NUXT_PUBLIC_*`、`vuefire.config` 或客户端代码中。请将本地的 `.env` 文件和凭据文件排除在版本控制之外。

## AppCheck %{#AppCheck}%

在开发环境中，如果 `appCheck.debug` 未设置或为 `true`，`FIREBASE_APPCHECK_DEBUG_TOKEN` 会提供一个[已注册的调试令牌](./app-check.md#Debug-Tokens)。请只在私有环境中使用它。显式设置 `debug: false` 会禁用这一覆盖。生产构建会禁用调试。

## 调试工具 %{#Debugging-utilities}%

[模拟器发现](./emulators.md)在开发环境中默认运行。在生产模式测试中，请在构建之前设置 `VUEFIRE_EMULATORS=true`。其他任何值都不会启用发现功能，而且 `vuefire.emulators: false` 始终优先。

对于 Hub 报告的服务，可以使用下列变量覆盖发现到的地址。请使用不带 URL 协议的 `host:port` 格式。

| 服务 | 变量 |
| --- | --- |
| Firestore | `FIRESTORE_EMULATOR_HOST` |
| Realtime Database | `FIREBASE_DATABASE_EMULATOR_HOST` |
| Authentication | `FIREBASE_AUTH_EMULATOR_HOST` |
| Storage | `FIREBASE_STORAGE_EMULATOR_HOST` |
| Functions | `FIREBASE_FUNCTIONS_EMULATOR_HOST` |

在构建和部署线上应用之前，请移除测试用的覆盖设置。
