---
description: 升级到搭配 VueFire 3.4 的 nuxt-vuefire 1.3，并检查 Node.js 版本要求、模块配置和服务端渲染。
---

# 升级到 Nuxt VueFire 1.3 %{#Upgrade-to-Nuxt-VueFire-1-2}%

**Nuxt VueFire 1.3** 会检查 Nuxt 版本是否为 3.6.2 或更高版本。请同时升级 `nuxt-vuefire` 和 `vuefire`。1.3 版本的模块需要 Node.js 22 或更高版本，以及 3.4.0 及以上的 VueFire 稳定版本。请针对本地、CI 和部署所用的运行时，检查[安装要求](./getting-started.md#Installation)。

```sh
npm install nuxt-vuefire@1.3.0 vuefire@3.4.0
```

如果现有的 SDK 版本满足[对等依赖的版本范围](./getting-started.md#Installation)，你可以继续使用它。

如果 Nuxt 版本低于已安装模块声明的最低版本，Nuxt 会禁用 VueFire 并显示 “Module `vuefire` is disabled”。此时，`import { useCurrentUser } from '#imports'` 等显式导入可能导致构建失败。

请在开发环境和生产环境中分别检查你的应用。如果你使用 Firestore，请重新加载一个服务端渲染的页面，并确认在[激活](./ssr.md#What-runs-where)之后时间戳仍然保留着它们的方法。

- 如果使用[会话 Cookie](./auth.md#Session-Cookie)，请在重定向前处理 `auth/login-blocked`。准备 Cookie 期间，新的登录或退出操作可能会中断正在进行的登录。
- 如果载荷中可能包含 Firestore 值，请保持启用 [Firestore 载荷处理程序](./configuration.md#Firestore-payloads)。如果只使用 Auth，可以设置 `firestorePayload: false`。

## 检查在服务端运行的代码 %{#Check-code-that-runs-on-the-server}%

- 在当前的 Nuxt 上下文中调用 `useCurrentUser()` 和 `getCurrentUser()`。将模块级的调用移到 setup、中间件或插件中。
- 使用激活后的用户资料进行显示。读取 ID 令牌或调用 Firebase 用户方法的代码，必须等待浏览器中的 Auth 实例就绪。SSR 的用户 payload 中不再包含令牌或 API 密钥。
- 如果你在 Nuxt 之外手动处理 SSR，请查看 [VueFire 3.3 迁移说明](https://github.com/vuejs/vuefire/blob/v3.3.0/CHANGELOG.md)。Nuxt 模块已经为请求隔离提供了 Vue 应用。

## 检查会话与部署 %{#Check-sessions-and-deployment}%

1. 确认服务器可以读取 Firebase Auth 用户。[会话撤销检查](./auth.md#Session-Cookie)默认是启用的。
2. 如果你自行处理 `/api/__session` 的响应，请在从 1.1 升级时更新判断逻辑。从 Nuxt VueFire 1.2 开始，ID 令牌签发超过 5 分钟时返回 `401`（原为 `301`），创建 Cookie 失败时返回 `500`（原为 `401`）。浏览器请求必须发送同源的 JSON。在反向代理之后，请转发 `X-Forwarded-Host` 和 `X-Forwarded-Proto`，以便[来源检查](./auth.md#Check-the-session-endpoint)能够看到公开的主机名。
3. 重新加载一个已通过身份验证的页面，检查是否带有 `Cache-Control: private, no-store`。退出登录后再次重新加载，确认私有数据已经消失。
4. 在私有的生产模式测试中，将 `VUEFIRE_EMULATORS=1` 替换为 `VUEFIRE_EMULATORS=true`。部署时请移除该标志。生产构建会忽略 App Check 的调试设置。

完整的版本历史请参阅 [Nuxt VueFire 更新日志](https://github.com/vuejs/vuefire/blob/nuxt-vuefire%401.3.0/packages/nuxt/CHANGELOG.md)。
