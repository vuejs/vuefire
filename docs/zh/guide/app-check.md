---
description: 使用 VueFire 为 Vue 应用配置 Firebase App Check，并在本地开发期间测试经过验证的请求。
---

# Firebase App Check %{#Firebase-App-Check}%

[App Check](https://firebase.google.com/docs/app-check) 帮助 Firebase 验证请求是否来自你的应用。请使用身份验证来识别用户，并使用安全规则对他们的操作进行授权。在 Nuxt 中，请[配置模块](/zh/nuxt/app-check.md)。

## 安装 %{#Installation}%

在 Firebase App Check 中注册你的 Web 应用，并选择 [reCAPTCHA Enterprise](https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider) 或 [reCAPTCHA v3](https://firebase.google.com/docs/app-check/web/recaptcha-provider)。为所选的提供方提供**公开的网站密钥**。在使用 Vite 构建的 Vue 3 应用中，请在挂载之前注册客户端模块。

```js
import { createApp } from 'vue'
import { ReCaptchaEnterpriseProvider } from 'firebase/app-check'
import { VueFire, VueFireAppCheck } from 'vuefire'
import { firebaseApp } from './firebase'
import App from './App.vue'

const app = createApp(App)
app.use(VueFire, {
  firebaseApp,
  modules: [
    VueFireAppCheck({
      provider: new ReCaptchaEnterpriseProvider('your-public-site-key'),
      isTokenAutoRefreshEnabled: true,
      debug: import.meta.env.DEV,
    }),
  ],
})
app.mount('#app')
```

如果使用 v3，请导入 `ReCaptchaV3Provider`，并配合你的 v3 网站密钥使用。在 SSR 应用中，请把浏览器专用的提供方放在客户端入口文件中。

要在 SSR 期间读取受保护的数据，请安装 `firebase-admin` 并配置能签发 App Check 令牌的服务端凭据。仅在服务端入口中，安装 VueFire 后、读取数据前，传入本次请求的 Vue 应用和配置了 `appId` 的 Firebase Web 应用。

<!-- stable -->
使用 **VueFire 3.1.9 至 3.3.0** 的 `vuefire/server` 时，需单独安装 `consola`。
<!-- end -->

<!-- next -->
从 **VueFire 3.4**（尚未发布）开始，VueFire 会自动安装 `consola`。
<!-- end -->

```js
import { ensureAdminApp, VueFireAppCheckServer } from 'vuefire/server'

VueFireAppCheckServer(app, ensureAdminApp(), firebaseApp)
```

## 验证本地与已部署的请求 %{#Verify-local-and-deployed-requests}%

在本地开发时，请在 **Firebase 控制台 → App Check → 应用（Apps）→ 管理调试令牌（Manage debug tokens）** 中注册生成的调试令牌。然后重新加载页面并尝试一次读取。请妥善保管调试令牌，不要公开。请参阅 [Firebase 调试提供方指南](https://firebase.google.com/docs/app-check/web/debug-provider)。

在生产环境中，VueFire 会忽略调试设置。在强制启用保护之前，请先查看已部署域名的 App Check 指标。如果请求失败，请检查提供方、网站密钥、已注册的域名以及 Firebase 应用 ID。
