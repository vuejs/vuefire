---
description: 通过 VueFire 组合式函数访问 Firebase 服务，并在 Vue 和 Nuxt 中初始化 Analytics 等仅限浏览器的服务。
---

# Firebase 服务 %{#Firebase-Services}%

在组件 setup 中调用某个服务的组合式函数，即可访问由 VueFire 插件配置好的 Firebase 实例。对于 Auth，请先[启用 Auth 模块](./auth.md)。

```vue
<script setup>
import {
  useFirebaseApp,
  useFirebaseAuth,
  useDatabase,
  useFirestore,
  useFirebaseStorage,
  // 等等
} from 'vuefire'

const firebaseApp = useFirebaseApp()
const auth = useFirebaseAuth()
const database = useDatabase()
const firestore = useFirestore()
const storage = useFirebaseStorage()
</script>
```

请在 setup 中调用这些组合式函数。在 Nuxt 中，可以使用[模块的自动导入](/zh/nuxt/configuration.md#Auto-imports)来访问当前应用。如果有多个 Firebase 应用，请把所需的 Firebase 应用传给相应的 SDK 函数，例如 `getFirestore(app)`。

## 其他 Firebase 服务 %{#Other-Firebase-Services}%

对于 VueFire 未涵盖的其他任何服务，你都应该直接使用 Firebase SDK，并将 Firebase 应用作为第一个参数传入：

```vue
<script setup>
import { useFirebaseApp } from 'vuefire'
import { getMessaging } from 'firebase/messaging'

const firebaseApp = useFirebaseApp()
const messaging = getMessaging(firebaseApp)
</script>
```

如果你经常这样做，可以为它创建一个组合式函数：

::: code-group 示例

```ts [composables/firebase-messaging.ts]
import { getMessaging } from 'firebase/messaging'
import { useFirebaseApp } from 'vuefire'

export function useFirebaseMessaging() {
  return getMessaging(useFirebaseApp())
}
```

```vue [MyComponent.vue]
<script setup>
import { useFirebaseMessaging } from '~/composables/firebase-messaging'

const messaging = useFirebaseMessaging()
</script>
```

:::

请在受支持的浏览器环境中使用 Messaging 和 Analytics 等仅限浏览器的服务。例如，在客户端入口文件中检查浏览器支持情况之后，再初始化 Analytics。

```ts
import { getAnalytics, isSupported } from 'firebase/analytics'
import { firebaseApp } from './firebase'

isSupported().then((supported) => {
  if (supported) getAnalytics(firebaseApp)
})
```

## Nuxt %{#Nuxt}%

对于 Analytics 等仅限浏览器的服务，请在[配置好 Nuxt VueFire](/zh/nuxt/getting-started.md) 之后使用客户端插件。将这个文件放在 `app/plugins/analytics.client.ts`（在 Nuxt 3 中为 `plugins/analytics.client.ts`）。`.client` 后缀可以让该插件不参与服务端渲染。

```ts
import { getAnalytics, isSupported } from 'firebase/analytics'

export default defineNuxtPlugin(async () => {
  const app = useFirebaseApp()
  const analytics = (await isSupported()) ? getAnalytics(app) : null
  return { provide: { analytics } }
})
```

在客户端代码中读取 `useNuxtApp().$analytics`。在记录事件之前，请先检查它是否可用。关于插件的注册和执行顺序，请参阅 [Nuxt 插件](https://nuxt.com/docs/4.x/guide/directory-structure/app/plugins)。
