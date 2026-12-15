---
description: Access Firebase services with VueFire composables and initialize browser-only services such as Analytics in Vue and Nuxt.
---

# Firebase Services

Call a service composable in component setup to access the Firebase instance configured by the VueFire plugin. For Auth, [enable the Auth module](./auth.md) first.

```vue
<script setup>
import {
  useFirebaseApp,
  useFirebaseAuth,
  useDatabase,
  useFirestore,
  useFirebaseStorage,
  // etc
} from 'vuefire'

const firebaseApp = useFirebaseApp()
const auth = useFirebaseAuth()
const database = useDatabase()
const firestore = useFirestore()
const storage = useFirebaseStorage()
</script>
```

Call these composables in setup. In Nuxt, use the [module's auto-imports](/nuxt/configuration.md#Auto-imports) to access the current app. For multiple Firebase apps, pass the desired Firebase app to the relevant SDK function, such as `getFirestore(app)`.

## Other Firebase Services

For any other service not covered by VueFire, you should use the Firebase SDK directly by passing the firebase app as the first parameter:

```vue
<script setup>
import { useFirebaseApp } from 'vuefire'
import { getMessaging } from 'firebase/messaging'

const firebaseApp = useFirebaseApp()
const messaging = getMessaging(firebaseApp)
</script>
```

If you find yourself using this very often, you can create a composable for it:

::: code-group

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

Use browser-only services such as Messaging and Analytics in supported browser environments. For example, initialize Analytics in your client entry point after checking browser support.

```ts
import { getAnalytics, isSupported } from 'firebase/analytics'
import { firebaseApp } from './firebase'

isSupported().then((supported) => {
  if (supported) getAnalytics(firebaseApp)
})
```

## Nuxt

For browser-only services such as Analytics, use a client plugin after [configuring Nuxt VueFire](/nuxt/getting-started.md). Put this file in `app/plugins/analytics.client.ts` (`plugins/analytics.client.ts` in Nuxt 3). The `.client` suffix keeps the plugin out of server rendering.

```ts
import { getAnalytics, isSupported } from 'firebase/analytics'

export default defineNuxtPlugin(async () => {
  const app = useFirebaseApp()
  const analytics = (await isSupported()) ? getAnalytics(app) : null
  return { provide: { analytics } }
})
```

Read `useNuxtApp().$analytics` in client code. Check that it is available before logging events. See [Nuxt plugins](https://nuxt.com/docs/4.x/guide/directory-structure/app/plugins) for registration and ordering.
