---
description: 在 Nuxt 服务端渲染期间加载 Firebase 数据，为查询分配键，并为已登录用户激活绑定。
---

# Nuxt 中的服务端渲染 %{#Server-side-rendering-in-Nuxt}%

如果首个 HTML 响应需要包含 Firebase 数据，请使用服务端渲染 (SSR)。Nuxt VueFire 会为每个 Vue 应用注册 VueFire 插件，并把初始数据传递给浏览器。同一个组件既可以用于服务端渲染，也可以用于实时更新。

## 各部分在哪里运行 %{#What-runs-where}%

1. 在 setup 期间，`useDocument()` 或 `useCollection()` 会注册一次初始读取。Vue 会等待组件的预取钩子执行完毕后再进行渲染。
2. Nuxt VueFire 会将初始状态存储在当前请求的 payload 中。即使多个请求共享同一个 Firebase 应用，状态和未完成的读取也只属于对应的 Vue 应用。
3. 浏览器会根据 payload 激活组件，并监听更新。当你离开页面时，VueFire 会停止该组件的监听器。

在原生支持 `AsyncLocalStorage` 的服务器上，使用 Nuxt VueFire 1.3 和 VueFire 3.4 时，Nuxt 中间件和插件中的 `useFirestore()` 在 `await` 之后仍使用当前请求的 Firebase 应用。自动导入的 `useFirebaseApp()` 需要 Nuxt 上下文，而该上下文可能在 `await` 之后丢失。直接调用 Firebase SDK 时，请在第一个 `await` 之前用 `const app = useFirebaseApp()` 获取应用，再将其传给 `getFirestore(app)`。默认应用可能属于访客会话。

请保持 Nuxt 的富 JSON payload 处于启用状态。VueFire 依靠它们在浏览器中恢复 Firestore 类型。如果页面重新加载后，`Timestamp` 丢失了 `toDate()` 或 `toMillis()` 方法，请检查你的 [Nuxt 版本](./getting-started.md#Installation)，并移除所有 `experimental.renderJsonPayloads: false` 设置。

对于这些组件中的绑定，你不需要调用 `useSSRInitialState()` 或 `usePendingPromises()`。请把与用户相关的 ref 放在 setup 中，或放在由 setup 调用的组合式函数中。模块级的 ref 的生命周期可能比请求更长。

## 选择 SSR 键 %{#Choose-an-SSR-key}%

VueFire 可以根据文档路径推断出一个键。但筛选条件不同的查询可能共享同一个路径。当你使用查询或者两次绑定同一个数据源时，请为每个绑定指定一个稳定且唯一的 `ssrKey`。服务端和浏览器中要使用相同的键。

```vue
<script setup>
import { collection, query, where } from 'firebase/firestore'

const todos = collection(useFirestore(), 'todos')
const open = useCollection(query(todos, where('done', '==', false)), {
  ssrKey: 'todos-open',
})
const completed = useCollection(query(todos, where('done', '==', true)), {
  ssrKey: 'todos-completed',
})
</script>

<template>
  <p>{{ open.length }} open, {{ completed.length }} completed</p>
</template>
```

可以使用[待办事项数据](./realtime-data.md#Filter-a-Firestore-collection)来试一试。查看页面源代码，检查初始的计数。然后修改某个文档的 `done` 字段，观察浏览器中的计数随之更新。

## 仅限浏览器的数据 %{#Browser-only-data}%

如果服务器无法读取某个用户的数据，请把绑定移到一个子组件中，并在 [`<ClientOnly>`](https://nuxt.com/docs/4.x/api/components/client-only) 中渲染这个子组件。如果只把模板放进 `<ClientOnly>`，父组件的 setup 仍然会在服务端运行。

```vue
<template>
  <ClientOnly>
    <PrivateTodos />
    <template #fallback>Loading your todos…</template>
  </ClientOnly>
</template>
```

对于纯客户端应用，请在 `nuxt.config.ts` 的顶层设置 `ssr: false`。关于静态路由和混合路由，请参阅[部署选项](./deployment.md)。

## 需要登录的页面 %{#Signed-in-pages}%

仅靠浏览器端的持久化，无法在初始 HTTP 请求中识别访问者。如果要在服务端渲染私有页面，请配置[会话 cookie](./auth.md#Session-Cookie) 和 Admin SDK。经过验证的会话可以让服务器以该用户的身份登录。用户的 Firebase 安全规则仍然适用于 Web SDK。

对于为已登录用户渲染的页面，Nuxt VueFire 会发送 `Cache-Control: private, no-store`。请避免对个性化路由进行预渲染或共享缓存的响应。你渲染或序列化到 payload 中的所有内容，都可以被浏览器访问。

如果重新加载后数据缺失，请对比[会话响应](./auth.md#Check-the-session-endpoint)、读取权限和 SSR 键。关于组件 setup 之外的绑定，请参阅[核心 SSR 指南](/zh/guide/ssr.md)。
