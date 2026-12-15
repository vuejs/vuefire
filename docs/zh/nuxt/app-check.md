---
description: 在 Nuxt VueFire 中设置 Firebase App Check，选择 reCAPTCHA 提供方，并在本地测试集成效果。
---

# Nuxt 中的 App Check %{#App-Check-in-Nuxt}%

[Firebase App Check](https://firebase.google.com/docs/app-check) 帮助 Firebase 服务识别来自你应用的请求。请将它与身份验证和安全规则配合使用。有效的 App Check 令牌并不能识别已登录的用户。

## 配置提供方 %{#Configure-the-provider}%

在 Firebase 控制台中注册你的 Web 应用，并配置 [reCAPTCHA Enterprise](https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider) 或 [reCAPTCHA v3](https://firebase.google.com/docs/app-check/web/recaptcha-provider)。将该提供方的公开网站密钥复制到你现有的 Nuxt 配置中。

```ts
export default defineNuxtConfig({
  vuefire: {
    // 保留你的 Firebase Web 应用配置，包括 appId。
    appCheck: {
      provider: 'ReCaptchaEnterprise',
      key: 'your-public-site-key',
      isTokenAutoRefreshEnabled: true,
    },
  },
})
```

如果使用 reCAPTCHA v3，请设置 `provider: 'ReCaptchaV3'` 并使用与之匹配的网站密钥。该模块会为你初始化 App Check。由于 Nuxt 会把这些设置暴露给浏览器，请不要把私密密钥放在 `vuefire.appCheck` 中。

## 服务端渲染 %{#Server-rendering}%

服务端插件需要 [Admin SDK](./environment-variables.md#Admin-SDK) 和 `vuefire.config.appId`。请确认该账号可以签发令牌。在 Firebase 中启用强制执行之前，请同时检查首次服务端渲染和后续浏览器导航所发出的请求。

## 调试令牌 %{#Debug-Tokens}%

在本地开发时，请在 `appCheck` 中设置 `debug: true`。打开浏览器控制台，然后在 Firebase 的 **App Check → 应用（Apps）→ 管理调试令牌（Manage debug tokens）** 中注册生成的令牌。重新加载应用并再次尝试读取。

你也可以在私有的开发环境中提供 [`FIREBASE_APPCHECK_DEBUG_TOKEN`](./environment-variables.md#AppCheck)。调试凭据会被发送到开发用的浏览器中。请妥善保管令牌和调试构建，不要公开，并撤销任何已泄露的令牌。请参阅 [Firebase 调试提供方指南](https://firebase.google.com/docs/app-check/web/debug-provider)。

即使设置了调试令牌，生产构建也会禁用调试。在使用模拟器且没有显式提供 Admin 凭据时，该模块会禁用 App Check。仅凭在模拟器中读取成功，无法验证强制执行是否生效。

对于不使用 Nuxt 的 Vue 应用，请参考 [Vue 插件配置](/zh/guide/app-check.md)。
