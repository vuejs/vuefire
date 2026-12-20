---
description: 在 Vue 中于服务端渲染 Firebase 数据，等待未完成的绑定，并用初始状态激活客户端。
---

# 服务端渲染 (SSR) %{#Server-Side-Rendering-SSR-}%

::: tip 提示
使用 Nuxt？[Nuxt SSR 指南](/zh/nuxt/ssr.md)介绍了自动激活、查询键和需要登录的页面。下面的手动集成方式适用于其他 Vue 配置。
:::

## VueFire 3.3 中的请求隔离 %{#Request-isolation-in-VueFire-3-3}%

为每个请求创建一个 Vue 应用。Firebase 应用可以共享，但每个 Vue 应用都拥有各自的未完成读取、初始状态和当前用户。请在注册绑定之前安装 VueFire，并且不要把请求数据放在模块级的 ref 中。

对于手动集成，请在渲染之前调用 `useSSRInitialState(undefined, firebaseApp, app)`，并使用框架提供的安全序列化器序列化填充后的状态。在客户端，请在挂载之前把恢复的状态传给 `useSSRInitialState(state, firebaseApp, app)`。对于组件中的绑定，VueFire 会注册预取钩子。对于其他绑定，请[等待未完成的读取](#Usage-outside-of-components)。

## 在 Vitesse 中使用 SSR %{#SSR-with-Vitesse}%

在服务端渲染期间，Vue 会等待组件中的绑定完成。两个示例都会读取一个测验文档，并让 VueFire 注册预取钩子。

<FirebaseExample>

```vue
<script setup>
import { ref as dbRef } from 'firebase/database'
import { useDatabaseObject, useDatabase } from 'vuefire'

const db = useDatabase()
const quizId = 'first'
const quizResults = useDatabaseObject(dbRef(db, 'quizzes/' + quizId))
</script>
```

```vue
<script setup>
import { doc } from 'firebase/firestore'
import { useDocument, useFirestore } from 'vuefire'

const db = useFirestore()
const quizId = 'first'
const quizResults = useDocument(doc(db, 'quizzes', quizId))
</script>
```

</FirebaseExample>

你只需要对数据进行转义和序列化并发送到客户端，再处理状态的激活 (hydration)。具体做法取决于你用来实现 SSR 的工具，但应该与下面这个使用 [Vitesse 模板](https://github.com/antfu/vitesse)的示例类似：

添加一个 `src/modules/vuefire.ts`（或 `.js`）文件：

```ts
// src/modules/vuefire.ts
import { initializeApp } from 'firebase/app'
import { VueFire, useSSRInitialState } from 'vuefire'
import type { UserModule } from '~/types'

export const install: UserModule = ({ isClient, initialState, app }) => {
  const firebaseApp = initializeApp({
    // 你的配置
  })

  app.use(VueFire, { firebaseApp })

  if (isClient) {
    // 在客户端复用初始状态
    useSSRInitialState(initialState.vuefire, firebaseApp, app)
  } else {
    // 在服务端，确保所有数据都被获取到这个对象中
    initialState.vuefire = useSSRInitialState(
      // 让 `useSSRInitialState` 为我们创建初始对象
      undefined,
      firebaseApp,
      app,
    )
  }
}
```

VueFire 会在组件 setup 中以及 `app.runWithContext()` 内部使用当前的 Vue 应用。在这些上下文之外，请把当前请求的 Vue 应用传给 `useSSRInitialState(state, firebaseApp, app)` 和 `await usePendingPromises(firebaseApp, app)`。在支持 `WeakRef` 的运行时中，如果只安装了一次 VueFire，那么只传入 Firebase 应用的现有调用仍然可以正常工作。在服务端，一旦有多个 Vue 应用共享同一个 Firebase 应用，VueFire 就要求显式传入应用或处于 Vue 上下文中，以免不同请求的数据相互混淆。在浏览器中，这些调用会使用最近安装的应用。

注意，vite-ssg（Vitesse 使用的工具）默认使用 `JSON.stringify()` 序列化状态。这种方式更快，但不支持 `Timestamp`、`GeoPoint`、`Bytes`、`VectorValue` 等 Firestore 值类型以及 Firebase 13 的 BSON 值，而且**如果你的数据来自用户**，还会让应用面临某些攻击。你可以使用自定义的 `transformState` 函数来处理这个问题：

```ts{6-9,18-22}
// src/main.ts
// https://github.com/Rich-Harris/devalue#usage
import * as devalue from 'devalue'
import { ViteSSG } from 'vite-ssg'
import App from './App.vue'
import {
  devalueCustomParsers,
  devalueCustomStringifiers,
} from 'vuefire'

export const createApp = ViteSSG(
  App,
  { routes },
  ({ app, router, initialState }) => {
    // ...
  },
  {
    transformState(state) {
      return import.meta.env.SSR
        ? devalue.stringify(state, devalueCustomStringifiers)
        : devalue.parse(state, devalueCustomParsers)
    },
  }
)
```

::: tip 提示
在 Nuxt 项目中，[`nuxt-vuefire` 插件](../nuxt/ssr.md)已经开箱即用地处理了这一点。
:::

Web 安全是一个很宽泛的话题，我们无法在这里全面介绍。推荐你阅读以下资源深入了解：

- [vite-ssg 中的状态序列化](https://github.com/antfu/vite-ssg#state-serialization)
- [Vue.js 的 SSR 最佳实践](https://vuejs.org/guide/best-practices/security.html#server-side-rendering-ssr)

## 缩小 Firestore 客户端包 %{#Smaller-Firestore-client-bundles}%

<!-- stable -->
使用 VueFire 3.3 时，请保留上面的序列化配置。
<!-- end -->

<!-- next -->
**从 VueFire 3.4（尚未发布）开始**，如果使用 `devalue` 辅助函数，可以在 `vite.config.ts` 的插件列表中添加 `VueFireVite()`。Vite 会在构建生产环境的客户端包时移除未使用的 Firestore 导出。如果无法确定 SDK 的导出，VueFire 会沿用原来的查找方式。

```ts
import { defineConfig } from 'vite'
import { VueFireVite } from 'vuefire/vite'

export default defineConfig({
  plugins: [VueFireVite()],
})
```

同时使用 `nuxt-vuefire` 1.3（尚未发布）和 VueFire 3.4 时，只要启用了 Firestore 载荷，Nuxt 就会自动添加该插件。
<!-- end -->

## 手动指定 SSR 键 %{#Manual-SSR-keys}%

只要条件允许，VueFire 会根据文档或集合的路径自动推断出 SSR 键。这意味着在某些场景下，**你必须手动提供 `ssrKey`**：

- 使用查询时。Firestore 查询没有路径，而 Realtime Database 查询会与同一数据上的所有其他查询共用同一路径。
- 多次绑定同一个文档时

在这些场景中，请把 `ssrKey` 作为第二个参数传给 `useDocument()`、`useCollection()` 等函数：

<FirebaseExample>

```ts
useDatabaseList(queryRef, { ssrKey: 'my-quiz' })
```

```ts
useCollection(queryRef, { ssrKey: 'my-quiz' })
```

</FirebaseExample>

在同一次 SSR 请求中，请为同一 Firebase 服务中的不同数据源分别指定唯一的 `ssrKey`。例如，为两个筛选条件不同的查询分别使用 `open-quizzes` 和 `closed-quizzes`。客户端应使用与服务端一一对应的键。如果两个查询共用一个键，两个绑定在水合时可能会收到相同的结果，权限错误也可能清除这个共享值。

<!-- next -->
**从 VueFire 3.4（尚未发布）开始**，在开发模式下，如果 VueFire 在待处理的 SSR 读取中检测到 Firestore 内或 Realtime Database 内的不同数据源共用同一个键，就会发出警告。
<!-- end -->

## 在组件之外使用 %{#Usage-outside-of-components}%

当绑定由 [Pinia](https://pinia.vuejs.org) store 管理时，暴露一个函数来返回绑定当前的 Promise。这样，每个展示测验的组件就都可以等待同一次读取。`usePendingPromises()` 会清空本次请求的待读取列表，导致第二个组件可能过早渲染。

```js
// stores/quiz.js
import { defineStore } from 'pinia'
import { doc } from 'firebase/firestore'
import { useDocument, useFirestore } from 'vuefire'

export const useQuizStore = defineStore('quiz', () => {
  const { data: quiz, promise } = useDocument(doc(useFirestore(), 'quizzes', 'first'))
  return { quiz, waitForQuiz: () => promise.value }
})
```

```vue
<script setup>
import { onServerPrefetch } from 'vue'
import { useQuizStore } from '~/stores/quiz'

const quizStore = useQuizStore()
onServerPrefetch(() => quizStore.waitForQuiz())
</script>
```

虽然推荐的做法是使用 `onServerPrefetch()`，但你也可以[使用 `<Suspense>`](https://vuejs.org/guide/built-ins/suspense.html#suspense)，从而在 `setup()` 中使用 `await`：

```vue
<script setup>
import { useQuizStore } from '~/stores/quiz'

const quizStore = useQuizStore()
await quizStore.waitForQuiz()
</script>
```
