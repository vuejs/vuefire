---
description: 在 Nuxt 中启用 Firebase Authentication，并使用会话 cookie 在服务端渲染期间识别已登录的用户。
---

# Nuxt 中的身份验证 %{#Authentication-in-Nuxt}%

使用 `auth: true` 来跟踪登录状态。 要在 SSR 期间识别用户，请配置 [Admin SDK 凭据](./getting-started.md#Configuring-the-Admin-SDK)或运行[模拟器](./emulators.md)。

在 `nuxt-vuefire` 1.3 中，如果两者都没有，服务端会以匿名方式渲染，用户仍可在浏览器中登录。

如果对私有页面的直接请求也必须识别出用户，请[启用会话 cookie](#Session-Cookie)。请保留[快速开始](./getting-started.md#Configuration)中的 Firebase Web 配置。

```ts
export default defineNuxtConfig({
  modules: ['nuxt-vuefire'],
  vuefire: {
    config: { /* 你的 Firebase Web 应用设置 */ },
    auth: true,
  },
})
```

## 登录与退出登录 %{#Sign-in-and-sign-out}%

在 Firebase Authentication 中启用 Google 提供方，并将应用的域名添加到已授权域名中。可以使用 [Auth 模拟器](./emulators.md)在本地试用整个流程。该模块会自动导入用户辅助函数。登录方法请从 `firebase/auth` 导入。

```vue
<script setup>
import { GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth'

const auth = useFirebaseAuth()
const user = useCurrentUser()
const message = ref('')

async function toggleSession() {
  if (!auth) return
  message.value = ''
  try {
    if (user.value) {
      await signOut(auth)
    } else {
      await signInWithPopup(auth, new GoogleAuthProvider())
    }
  } catch {
    message.value = 'Could not update your session. Please try again.'
  }
}
</script>

<template>
  <p v-if="user">Signed in as {{ user.displayName || user.email || user.uid }}</p>
  <button @click="toggleSession">{{ user ? 'Sign out' : 'Sign in with Google' }}</button>
  <p v-if="message" role="alert">{{ message }}</p>
</template>
```

`useFirebaseAuth()` 在服务端会返回 `null`。请使用 `useCurrentUser()` 获取响应式的用户资料数据。在激活期间，初始的用户资料包含 `uid` 和 `displayName` 等字段。在调用需要完整 Firebase 用户对象的方法之前，请先等待浏览器中的 Firebase Auth 就绪。

## 保护路由 %{#Protect-a-route}%

`getCurrentUser()` 会等待初始的 Auth 状态。请在组件、插件或路由中间件中使用 Nuxt 自动导入的版本，以便服务器读取当前请求。在这些上下文之外，请在 `nuxtApp.runWithContext()` 中调用它。

对于 SSR 应用，请在使用这个中间件之前先启用[会话 cookie](#Session-Cookie)。如果只在浏览器中进行身份验证，请在客户端渲染的路由上使用它。创建 `app/middleware/auth.ts`（在 Nuxt 3 中为 `middleware/auth.ts`）。

```ts
export default defineNuxtRouteMiddleware(async () => {
  const user = await getCurrentUser()
  if (!user) return navigateTo('/login')
})
```

将该中间件应用到私有页面上，例如 `app/pages/account.vue`。登录页面应保持公开，以避免出现重定向循环。

```vue
<script setup>
definePageMeta({ middleware: ['auth'] })
const user = useCurrentUser()
</script>

<template>
  <p v-if="user">Account {{ user.uid }}</p>
</template>
```

中间件控制的是导航。数据访问权限请使用 [Firebase 安全规则](https://firebase.google.com/docs/rules)来强制执行，并在服务端接口中单独验证授权。如果要在私有页面已经打开时处理退出登录，请在该页面的 setup 中侦听用户。

```ts
watch(user, (current, previous) => {
  if (previous && !current) return navigateTo('/login')
})
```

### 刷新页面时重定向 %{#Redirects-on-reload}%

如果通过 `<NuxtLink>` 可以打开 `/account`，但刷新页面或直接访问该地址时却被重定向到 `/login`，请检查 `nuxt.config.ts` 中的 `routeRules`。预渲染页面时，Nuxt 会在构建期间执行中间件，此时没有用户会话。因此，即使启用了会话 cookie，生成的 HTML 也可能包含重定向指令。

请将所有受保护的路由排除在预渲染范围之外。默认情况下，即使没有设置 `'**': { prerender: true }` 规则，`nuxt generate` 也可能通过指向 `/account` 的链接发现并预渲染该页面。

- 使用 **SSR** 时，请设置 `'/account': { prerender: false }`。你需要运行一个[已配置 Admin SDK 并启用会话 cookie](#Session-Cookie) 的 Nuxt 服务器。
- 如果**仅在浏览器中进行身份验证**，请设置 `'/account': { prerender: false, ssr: false }`。使用静态托管时，请设置重写规则，对 `/account` 的请求返回 Nuxt 为 SPA 生成的回退文件 `200.html`。仅当[整个应用都在客户端渲染](./deployment.md#Client-only-app)时才使用 `index.html`。

## 自定义 Auth 依赖 %{#Customizing-your-Auth-dependencies}%

```ts
export default defineNuxtConfig({
  vuefire: {
    // 在这里保留你的 Web 应用配置。
    auth: {
      enabled: true,
      persistence: ['browserSession'],
    },
  },
})
```

- `persistence` 默认为 `['indexedDBLocal', 'browserLocal']`。使用 `browserSession` 可以实现仅限当前标签页的持久化，使用 `inMemory` 则可以避免持久化到浏览器存储中。
- `popupRedirectResolver` 默认为 `'browser'`。只有在不使用弹出窗口或重定向登录时，才将它设置为 `false`。
- `errorMap` 在开发环境中默认为 `'debug'`，在生产环境中默认为 `'prod'`。将它设置为 `false` 可以省略显式的错误映射。

关于底层 SDK 选项，请参阅 [Firebase Auth 依赖](https://firebase.google.com/docs/auth/web/custom-dependencies)。

## 会话 Cookie %{#Session-Cookie}%

启用 SSR 并[配置 Admin SDK](./getting-started.md#Configuring-the-Admin-SDK)。服务账号需要拥有读取 Auth 用户和创建会话 cookie 的权限。使用远程签名时，请启用 IAM Service Account Credentials API，并按照 [Firebase 自定义令牌指南](https://firebase.google.com/docs/auth/admin/create-custom-tokens#iam_api_not_enabled)中的说明授予相应的签名权限。

```ts
export default defineNuxtConfig({
  vuefire: {
    // 在这里保留你的 Web 应用配置和 Admin SDK 设置。
    auth: { enabled: true, sessionCookie: true },
  },
})
```

该模块会把一个新的 ID 令牌 POST 到 `/api/__session`，并将生成的会话存储在 `__session` cookie 中。在下一次页面请求时，服务器会在渲染之前验证这个 cookie。退出登录即可清除它。

<!-- next -->
**`main` 分支上的 Auth 租户支持（尚未发布，计划在 Nuxt VueFire 1.4 和 VueFire 3.5 中提供）。** Nuxt VueFire 1.3 在项目级别验证 Cookie。如果你在 VueFire 3.4 中使用租户会话，请同时升级这两个包。只升级 Core 可能导致服务器在 SSR 时向已登录的用户显示访客页面。

在 `nuxt.config.ts` 中为每个部署设置一个固定的 `tenantId`。浏览器和服务器使用该 ID 登录和验证会话。切勿从客户端请求中获取租户 ID。为每个租户使用独立的主机，并将 `__session` 的作用域限制在该主机上。

使用会话 Cookie 时，Web 应用和 Admin SDK 在运行时必须使用同一个 Firebase 项目。如果应用环境变量后 `config.projectId` 和 `admin.options.projectId` 仍不一致，服务器将拒绝创建会话，并以访客身份渲染页面。如果未设置 `admin.options.projectId`，还要检查 `FIREBASE_CONFIG` 中的项目。

```ts
export default defineNuxtConfig({
  vuefire: {
    // 在这里保留你的 Web 应用配置和 Admin SDK 设置。
    auth: { tenantId: 'tenant-a', sessionCookie: true },
  },
})
```

如果只需在浏览器中登录，可以省略 `sessionCookie`。省略 `tenantId` 时，服务器只接受项目级会话。如果 Firebase 恢复的用户不属于配置的租户，即使该用户在 SDK 中仍处于登录状态，`useCurrentUser().value` 也会返回 `null`。直接使用 SDK 中的用户之前，请检查 `auth.currentUser?.tenantId`。

如果在同一主机上移除 `tenantId`，浏览器中的 `useCurrentUser()` 仍可能返回原租户的用户，而服务器会将其视为访客。路由中间件也应检查租户。

在更改或移除 `tenantId` 或退出匿名账号之前，请在原租户中调用 `await linkWithCredential(user, credential)`，将[登录凭据关联到匿名账号](https://firebase.google.com/docs/auth/web/anonymous-auth)。关联成功后再退出。重新登录原账号时，必须配置原来的 `tenantId`。如果已更改或移除该配置，请在关联凭据或重新登录前恢复原值。关联操作不会将数据转移到其他租户。

重定向后，Firebase 可能在服务器设置会话 Cookie 之前就已完成登录。如果设置失败或超时，Nuxt 会停止启动。浏览器可能仍处于登录状态，而 SSR 仍以访客身份或使用之前的会话渲染页面。请检查会话端点，然后重新加载页面以重试。

如果重定向失败且 Firebase 恢复为访客状态，Nuxt 仅在 Cookie 未发生变化时清除 SSR 使用的会话。请尽量将会话端点放在 Cookie 的路径下。否则，请将已渲染页面路径下的内部 `POST` 请求转发给 Nuxt，以便在同一个请求中检查并清除 Cookie。

请先部署新的会话端点，再部署新客户端。旧服务器可能会忽略 `X-VueFire-Verify-Only: 1`，在 Firebase 确认重定向登录之前就设置 `__session`。这样，即使浏览器端登录失败，SSR 仍可能显示用户已登录。回滚时，请先恢复旧版客户端。保留新端点，直到所有使用新版客户端的标签页都已重新加载或关闭。

启用会话 Cookie 后，在切换租户或在租户账号与项目账号之间切换之前，请先执行 `await signOut(auth)` 退出已恢复的账号。Firebase 将用户恢复到 `auth.currentUser` 后，VueFire 会阻止直接切换并返回 `auth/login-blocked`。由于 Firebase 可能在恢复用户之前处理重定向，请在调用 `signInWithRedirect` 之前退出登录。Firebase 可能会直接返回现有匿名用户，而不会尝试重新登录。

如果反向代理占用了 `/api`，可以在 `main`（尚未发布）中设置 `auth: { sessionCookie: { endpoint: '/mint' } }`。路径必须以 `/` 开头，并且相对于 Nuxt 的 `app.baseURL`。每个路径段只能包含 ASCII 字母、数字、下划线和连字符。请将最终路径的请求转发给同源的 Nuxt 服务。Cookie 的名称和路径保持不变。

部署或回滚路径变更时，请将新旧两个路径上的 `POST` 请求都转发给会话处理程序，直到所有打开的标签页都已重新加载。旧版客户端可能会将状态码为 `200` 的 HTML 回退页面误判为退出登录成功，此时会话 cookie 仍然存在。
<!-- end -->

请等待每次登录或退出登录操作完成后再开始下一次操作。

**从 `nuxt-vuefire` 1.3.0 起**，如果在模块准备 cookie 请求期间，新的登录或退出登录操作取代了先前的登录操作，Firebase 会拒绝先前的登录并返回 `auth/login-blocked` 错误。Firebase 仍在验证凭据时，模块无法取消登录。请在重定向前处理该错误。

默认情况下，该 cookie 使用 `secure: true`、`httpOnly: true`、`sameSite: 'lax'` 和 `path: '/'`。Firebase 会话的有效期为五天。传入一个以秒为单位设置 `maxAge` 的选项对象，只会改变浏览器 cookie 的有效期。更长的 cookie 有效期并不能延长 Firebase 会话。

**撤销检查默认开启。** 验证时会为有效的 cookie 额外查询一次用户。如果会话已被撤销、用户已被停用或删除，或者验证失败，页面都会以未登录状态渲染。设置 `sessionCookie: { checkRevoked: false }` 会跳过这次查询，可能导致已撤销的会话在过期之前仍然可用。新会话始终会检查撤销状态。`vuefire/server` 中的 `decodeSessionCookie()` 也使用相同的默认值。请参阅 [Firebase 会话管理](https://firebase.google.com/docs/auth/admin/manage-cookies)。

## 检查会话接口 %{#Check-the-session-endpoint}%

登录，重新加载一个受保护的页面，然后退出登录。在浏览器的网络面板中查看 `POST /api/__session` 的状态码。请避免在日志中记录令牌或 cookie。

<!-- next -->
如果在 `main` 中配置了上述自定义端点，请改为检查 `POST /mint`。如果 `app.baseURL` 为 `/store/`，则检查 `POST /store/mint`。

`main` 上的客户端在设置 cookie 时只接受 `201`，在清除时只接受 `204`。如果登录或退出登录被阻止，请重新加载应用后再试。
<!-- end -->

| HTTP 状态码 | 含义 |
| --- | --- |
| 201 | 服务器设置了会话 cookie。 |
| 204 | 服务器在退出登录时清除了 cookie。 |
| 401 | ID 令牌无效，或者签发时间已超过五分钟。请重新登录以获取新的令牌。 |
| 403 | 请检查 JSON 内容类型和同源请求头。 |
| 404 | 请确认 Nuxt 构建应用时已启用 SSR、Auth、`sessionCookie`，以及 Admin 凭据或模拟器发现。 |
| 500 | 请检查 Admin SDK 的配置和权限。发生意外的验证失败时，现有的 cookie 会被保留。 |

在反向代理之后，请通过 `X-Forwarded-Host` 和 `X-Forwarded-Proto` 转发原始的主机和协议。如果浏览器没有发送 `Sec-Fetch-Site`，模块会在比较来源时使用它们。
