---
description: 升级到搭配 VueFire 3.3 的 nuxt-vuefire 1.2，并检查 Node.js 版本要求、模块配置和服务端渲染。
---

# 升级到 Nuxt VueFire 1.2 %{#Upgrade-to-Nuxt-VueFire-1-2}%

<!-- next -->
如需试用 [Nuxt VueFire 1.3（尚未发布）](./getting-started.md#Installation)，请按照安装步骤操作，跳过下方的稳定版安装命令。
<!-- end -->

请直接检查你的 Nuxt 版本。`nuxt-vuefire@1.2.0` 声明的最低版本为 Nuxt 3.1.0。

<!-- next -->
**Nuxt VueFire 1.3（尚未发布）** 会检查 Nuxt 版本是否为 3.6.2 或更高版本。
<!-- end -->

如果 Nuxt 版本低于已安装模块声明的最低版本，Nuxt 会禁用 VueFire 并显示 “Module `vuefire` is disabled”。此时，`import { useCurrentUser } from '#imports'` 等显式导入可能导致构建失败。

请在开发环境和生产环境中分别检查你的应用。如果你使用 Firestore，请重新加载一个服务端渲染的页面，并确认在[激活](./ssr.md#What-runs-where)之后时间戳仍然保留着它们的方法。

请同时升级 `nuxt-vuefire` 和 `vuefire`。1.2 版本的模块需要 Node.js 22 或更高版本，以及 3.3.0 及以上的 VueFire 稳定版本。请针对本地、CI 和部署所用的运行时，检查[安装要求](./getting-started.md#Installation)。

从 1.1.x 升级到 1.2.0 时，请安装以下版本。如果已经使用 1.2.0，请跳过此命令。

```sh
npm install nuxt-vuefire@1.2.0 vuefire@3.3.0
```

这些版本新增了对 Firebase 13 和 Firebase Admin 14 的支持。如果现有的 SDK 版本满足[对等依赖的版本范围](./getting-started.md#Installation)，你可以继续使用它。

## 检查在服务端运行的代码 %{#Check-code-that-runs-on-the-server}%

- 在当前的 Nuxt 上下文中调用 `useCurrentUser()` 和 `getCurrentUser()`。将模块级的调用移到 setup、中间件或插件中。
- 使用激活后的用户资料进行显示。读取 ID 令牌或调用 Firebase 用户方法的代码，必须等待浏览器中的 Auth 实例就绪。SSR 的用户 payload 中不再包含令牌或 API 密钥。
- 如果你在 Nuxt 之外手动处理 SSR，请查看 [VueFire 3.3 迁移说明](https://github.com/vuejs/vuefire/blob/v3.3.0/CHANGELOG.md)。Nuxt 模块已经为请求隔离提供了 Vue 应用。

## 检查会话与部署 %{#Check-sessions-and-deployment}%

1. 确认服务器可以读取 Firebase Auth 用户。[会话撤销检查](./auth.md#Session-Cookie)默认是启用的。
2. 更新解析 `/api/__session` 响应的代码。过期的令牌现在会返回 `401`，而创建 cookie 失败会返回 `500`。浏览器请求必须发送同源的 JSON。在反向代理之后，请转发 `X-Forwarded-Host` 和 `X-Forwarded-Proto`，以便[来源检查](./auth.md#Check-the-session-endpoint)能够看到公开的主机名。
3. 重新加载一个已通过身份验证的页面，检查是否带有 `Cache-Control: private, no-store`。退出登录后再次重新加载，确认私有数据已经消失。
4. 在私有的生产模式测试中，将 `VUEFIRE_EMULATORS=1` 替换为 `VUEFIRE_EMULATORS=true`。部署时请移除该标志。生产构建会忽略 App Check 的调试设置。

完整的版本历史请参阅 [Nuxt VueFire 更新日志](https://github.com/vuejs/vuefire/blob/nuxt-vuefire%401.2.0/packages/nuxt/CHANGELOG.md)。
