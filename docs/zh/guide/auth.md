---
description: 注册 VueFireAuth，实现用户登录与退出登录，读取当前 Firebase 用户并保护 Vue Router 路由。
---

# Firebase 身份验证 %{#Firebase-Authentication}%

使用 `VueFireAuth()` 跟踪已登录的用户，并使用 Firebase Auth 的方法来更改会话。对于 Nuxt，请[在模块中启用 Auth](/zh/nuxt/auth.md)，并使用能够感知请求的辅助函数。

## 安装 %{#Installation}%

在 Firebase Authentication 中启用一个登录提供方。在 Vue 3 应用中，请在[注册 VueFire](./getting-started.md#Setup) 时添加 Auth 模块。

```js
// src/main.js
import { createApp } from 'vue'
import { VueFire, VueFireAuth } from 'vuefire'
import { firebaseApp } from './firebase'
import App from './App.vue'

const app = createApp(App)
app.use(VueFire, { firebaseApp, modules: [VueFireAuth()] })
app.mount('#app')
```

## Auth 实例 %{#Auth-instance}%

在 setup 中使用 `useFirebaseAuth()` 访问 Auth。它在服务端会返回 `null`。请在用户操作中调用浏览器端的登录方法。

### 提供方 %{#Providers}%

对于 [Google 登录](https://firebase.google.com/docs/auth/web/google-signin)，请启用 Google 提供方并为你网站的域名授权。这个组件使用的是弹出窗口。

```vue
<script setup>
import { ref } from 'vue'
import { GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth'
import { useCurrentUser, useFirebaseAuth } from 'vuefire'

const auth = useFirebaseAuth()
const user = useCurrentUser()
const message = ref('')

async function toggleSession() {
  if (!auth) return
  message.value = ''
  try {
    if (user.value) await signOut(auth)
    else await signInWithPopup(auth, new GoogleAuthProvider())
  } catch {
    message.value = 'Could not update your session. Please try again.'
  }
}
</script>

<template>
  <p v-if="user === undefined">Checking sign-in…</p>
  <template v-else>
    <p v-if="user">Hello {{ user.displayName || user.email || user.uid }}</p>
    <button @click="toggleSession">{{ user ? 'Sign out' : 'Sign in with Google' }}</button>
  </template>
  <p v-if="message" role="alert">{{ message }}</p>
</template>
```

如果要使用重定向，请从 `firebase/auth` 中导入 `signInWithRedirect` 和 `getRedirectResult`。在点击事件处理函数中开始重定向，并在浏览器返回后读取其结果。请参阅 [Firebase 的重定向指南](https://firebase.google.com/docs/auth/web/redirect-best-practices)。

## 当前用户 %{#Current-User}%

`useCurrentUser()` 返回一个 ref。在 JavaScript 中使用 `user.value`，在模板中则直接使用 `user`。

| 值 | 显示内容 |
| --- | --- |
| `undefined` | Firebase 仍在解析初始会话。 |
| `null` | 当前应用没有可用的用户。请提供登录入口。 |
| 一个用户对象 | 使用 `uid` 作为身份标识，使用 `displayName` 或 `email` 作为显示名称。 |

可以把[当前用户作为响应式数据源](./realtime-data.md#Switch-subscriptions)，在账号变化时启动和停止监听器。

<!-- next -->
在 `main` 分支上（尚未发布，计划在 VueFire 3.5 中提供），退出登录或切换账号时，`VueFireAuth()` 还会丢弃 VueFire 保留的数据，因此新组件不会再以这些数据开始。Firestore 自身的缓存不会被清除。在服务器响应之前，新的监听器仍可能从中收到上一个账号的文档。

使用自定义 SSR 时，如果服务器为已登录的用户渲染了页面，请在客户端将该用户传给 `VueFireAuth(initialUser)`。如果使用固定租户，请调用 `VueFireAuth({ tenantId, initialUser })`。如果该用户不属于配置的租户，或浏览器会话与该用户不匹配，VueFire 会丢弃该用户的缓存数据。请先用 `useSSRInitialState()` 恢复首次渲染的状态，再传入替换状态，因为会话不匹配时 VueFire 可能会丢弃第一个载荷。请发送一个包含其 `uid`、`tenantId` 以及页面所显示字段（例如 `displayName`）的普通对象，因为 `createServerUser()` 的结果无法序列化。Nuxt 会自动完成这一步。

使用 `:key="JSON.stringify(user ? [user.tenantId ?? null, user.uid] : null)"`，可以在切换账号时重新挂载显示该账号数据的组件。即使两个租户使用相同的 UID，键也会变化。
<!-- end -->

### 等待用户加载完成 %{#Wait-for-the-user-to-be-loaded}%

在浏览器中保留 `VueFireAuth()` 来跟踪登录状态。向守卫传入 `app` 不会将浏览器会话传给服务端。使用 SSR 时，请为每个请求创建独立的 Vue 应用和路由器。在服务端安装 VueFire 时**不要**添加 `VueFireAuth()`，以免其监听器覆盖已验证的用户。安装 `firebase-admin`，配置 Admin 凭据并使用名为 `__session` 的 [Firebase 会话 Cookie](https://firebase.google.com/docs/auth/admin/manage-cookies)。

从 **VueFire 3.4**开始，VueFire 会自动安装 `consola`。

使用 **VueFire 3.1.9 至 3.3.0** 的 `vuefire/server` 时，需单独安装 `consola`。

本自定义示例要求由同一台 HTTPS 服务器直接提供应用、SSR 路由和 `/api/session`，以便服务器同时收到 `__session` 和浏览器标识符 Cookie。[Firebase Hosting](https://firebase.google.com/docs/hosting/manage-cache#using_cookies) 将请求重写到 Cloud Functions 或 Cloud Run 时只转发 `__session`，因此无法使用此双 Cookie 方案。

所有标签页共享 `__session`。请使用 Auth 的本地持久化功能让各标签页使用同一账号。此 SSR 流程不能使用 `browserSessionPersistence`。

上面的弹窗示例只处理浏览器登录。使用 SSR 时，请改用下面的函数登录和退出，并传入服务端提供的 CSRF 令牌。换取 Cookie 后请保留浏览器登录状态，以便 `VueFireAuth()` 和客户端守卫识别用户。两个步骤均成功后再导航。若有失败，请显示错误并允许重试。 如果弹窗登录成功后创建 Cookie 失败，请提供单独的重试按钮，用当前用户再次调用 `signInWithSession`。此时点击原来的切换按钮会退出登录。

如果 `__session` 已过期但浏览器仍处于登录状态，请使用同一个重试按钮请求新的 Cookie，无需再次打开弹窗。 用户主动退出时，服务器应记录退出时间。其他标签页可能仍缓存着该用户，因此只有验证 `auth_time` 晚于退出时间后才能签发新的 Cookie。

如果服务器要求用户最近曾登录，请提供一个调用 `signInWithSession(auth, csrfToken, true)` 的按钮。仅刷新 ID 令牌不会改变 `auth_time`。 Firebase 时间戳的精度为秒。如果登录和退出发生在同一秒内，请保留严格的时间比较，等到下一秒再重新进行身份验证。

所有标签页都应使用同一把独占锁，直到收到 Cookie 响应且浏览器完成 Auth 更新后才释放。第二个并发操作会立即失败，此时可提示用户重试。本示例要求在安全上下文中使用 Web Locks API 和 `AbortSignal.timeout()`。 如果请求超时，服务器可能已经提交了更改，请在重试前获取新的 CSRF 令牌。

```js
// client/session.js
import { GoogleAuthProvider, reauthenticateWithPopup, signInWithPopup, signOut } from 'firebase/auth'

async function updateCookie(idToken, csrfToken) {
  const response = await fetch('/api/session', {
    method: 'POST',
    signal: AbortSignal.timeout(10_000),
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
    body: JSON.stringify({ idToken }),
  })
  if (!response.ok) throw new Error('Could not update the server session')
}

function withSessionLock(action) {
  return navigator.locks.request('vuefire-session', { ifAvailable: true }, (lock) => {
    if (!lock) throw new Error('A session change is in progress')
    return action()
  })
}

export async function signInWithSession(auth, csrfToken, reauthenticate = false) {
  return withSessionLock(async () => {
    const provider = new GoogleAuthProvider()
    let user = auth.currentUser
    if (!user || user.tenantId !== auth.tenantId) {
      user = (await signInWithPopup(auth, provider)).user
    } else if (reauthenticate) {
      await reauthenticateWithPopup(user, provider)
    }
    await updateCookie(await user.getIdToken(reauthenticate), csrfToken)
  })
}

export async function signOutWithSession(auth, csrfToken) {
  return withSessionLock(async () => {
    await updateCookie(null, csrfToken)
    await signOut(auth)
  })
}
```

请在应用中实现 `POST /api/session`，验证请求来源和 CSRF 令牌。对于已验证且来自近期登录的 ID 令牌，使用 Admin SDK 创建会话 Cookie，并为 `__session` 设置 `HttpOnly`、`Secure`、`SameSite=Lax` 和 `Path=/`。收到 `idToken: null` 时，请使用原有路径和域名，设置 `Max-Age=0` 使同一 Cookie 过期。只有在设置或清除 Cookie 后才返回成功。

请求期间禁用这两个操作。为防止延迟响应恢复会话，请在独立的 `HttpOnly` Cookie 中保存不透明的浏览器标识符，退出后仍保留它。将 CSRF 令牌绑定到此标识符和服务器端的版本号。提交时，在同一原子操作中校验并递增版本号，然后按标识符和新版本号保存新 `__session` Cookie 的哈希值（退出时清除该值）。拒绝过期的请求，在下次操作前获取新的 CSRF 令牌。调用 `installServerAuth` 前，中间件必须忽略哈希值与该浏览器当前记录不匹配的 Cookie。

在服务端入口中，为每个请求读取经过验证的用户。

```js
// server/auth.js
import { getAuth } from 'firebase-admin/auth'
import { VueFire } from 'vuefire'
import {
  AUTH_COOKIE_NAME,
  createServerUser,
  decodeSessionCookie,
  ensureAdminApp,
  VueFireAuthServer,
} from 'vuefire/server'

export async function installServerAuth(app, firebaseApp, cookies) {
  app.use(VueFire, { firebaseApp })
  const admin = ensureAdminApp()
  const claims = await decodeSessionCookie(cookies[AUTH_COOKIE_NAME], admin)
  const user = claims ? createServerUser(await getAuth(admin).getUser(claims.uid)) : null
  VueFireAuthServer(firebaseApp, app, user)
}
```

在异步服务端入口中，先将解析后的请求 Cookie 传给 `await installServerAuth(app, firebaseApp, cookies)`，再注册守卫或开始导航。如果 Cookie 缺失或无效，用户为 `null`。这一步为守卫设置 VueFire 用户，不会在服务端登录 Firebase Web SDK。

`getCurrentUser()` 会一直等待，直到初始状态解析完成。请在安装 VueFire 之后、`app.use(router)` 之前注册 Vue Router 导航守卫，使它能覆盖首次导航。该示例假设已经配置好了路由器，并且有一个公开的 `/login` 页面。 传入本次请求创建的 Vue 应用，以便守卫在没有注入上下文时也能找到对应的 Firebase 应用。

```js
import { getCurrentUser } from 'vuefire'

router.beforeEach(async (to) => {
  if (!to.meta.requiresAuth) return
  const user = await getCurrentUser(undefined, app)
  if (!user) return '/login'
})
```

导航守卫只在导航时运行。如果要在已打开的页面上响应退出登录，请在该页面或布局中侦听 `useCurrentUser()`。数据权限请在 [Firebase 安全规则](https://firebase.google.com/docs/rules)中强制执行。

## 自定义 Auth 依赖 %{#Customize-Auth-dependencies}%

如果你需要控制持久化方式或弹出窗口解析器，请将 modules 数组中的 `VueFireAuth()` 替换为 `VueFireAuthWithDependencies()`。例如，如果要把浏览器会话限制在单个标签页内，请导入以下依赖，并在数组中使用 `authModule`。

此示例仅适用于纯客户端身份验证。如果各标签页使用不同账号，SSR 可能会根据共享的 Cookie 显示其他用户的数据。

```js
import { VueFireAuthWithDependencies } from 'vuefire'
import { browserPopupRedirectResolver, browserSessionPersistence } from 'firebase/auth'

const authModule = VueFireAuthWithDependencies({
  dependencies: {
    persistence: [browserSessionPersistence],
    popupRedirectResolver: browserPopupRedirectResolver,
  },
})
```

关于其他环境，请参阅 [Firebase Auth 依赖](https://firebase.google.com/docs/auth/web/custom-dependencies)。

## 选择 Auth 租户 %{#Choose-an-Auth-tenant}%

在 VueFire 3.4 中，登录前需在浏览器中设置 `auth.tenantId = 'tenant-a'`，每次刷新页面后都要重新设置。更改 `tenantId` 后，`auth.currentUser` 仍保持登录状态。要隔离已保存的会话，请为每个租户使用[名称不同的 Firebase 应用](https://docs.cloud.google.com/identity-platform/docs/multi-tenancy-authentication)，并为每个 Auth 实例指定一个固定租户。

使用 SSR 时，从服务端配置中读取 `tenantId`。验证 ID 令牌、创建和验证会话 Cookie 以及调用 `getUser(uid)` 时，都要使用 `const tenantAuth = getAuth(admin).tenantManager().authForTenant(tenantId)`。切勿回退到 UID 相同的项目级账号。请隔离各租户的 `__session` Cookie，例如为每个租户使用不同的主机名。

在 VueFire 3.4 中，请同时替换 `installServerAuth()` 中的 `claims` 和 `user` 声明。使用 `tenantAuth.verifySessionCookie(cookie, true)` 验证 Cookie，再使用 `tenantAuth.getUser(claims.uid)` 获取用户。如果没有 Cookie 或验证失败，请将 `user` 设为 `null` 并跳过用户查询。

<!-- next -->
在 `main` 分支上（尚未发布，计划在 VueFire 3.5 中提供），你可以在浏览器中注册 VueFire 时指定租户。

```js
app.use(VueFire, {
  firebaseApp,
  modules: [VueFireAuth({ tenantId: 'tenant-a' })],
})
```

`VueFireAuth(initialUser)` 仍然可用。使用 `VueFireAuthWithDependencies()` 时，请将 `tenantId` 和 `dependencies` 放在同一层级。如果初始用户或恢复的用户属于其他租户或不属于任何租户，`useCurrentUser().value` 会返回 `null`。VueFire 会保留 SDK 会话，因此使用 SDK 中已登录的用户前，请先检查 `auth.currentUser?.tenantId`。

在 `main` 分支上，如果未传入预期的租户 ID，`decodeSessionCookie()` 会拒绝租户的 Cookie。请将上方 `installServerAuth()` 中 `claims` 和 `user` 的声明替换为以下代码。

```js
const tenantId = 'tenant-a'
const tenantAuth = getAuth(admin).tenantManager().authForTenant(tenantId)
const claims = await decodeSessionCookie(cookies[AUTH_COOKIE_NAME], admin, true, tenantId)
const user = claims ? createServerUser(await tenantAuth.getUser(claims.uid)) : null
```
<!-- end -->
