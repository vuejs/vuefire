# Server Side Rendering (SSR)

:::tip
Using Nuxt? The [Nuxt SSR guide](/nuxt/ssr.md) covers automatic hydration, query keys and signed-in pages. The manual integration below is for other Vue setups.
:::

## Request isolation in VueFire 3.3

Create a Vue app for each request. A Firebase app can be shared, but each Vue app owns its pending reads, initial state and current user. Install VueFire before registering bindings. Keep request data out of module-level refs.

For manual integrations, call `useSSRInitialState(undefined, firebaseApp, app)` before rendering. Serialize the populated state with your framework's safe serializer. On the client pass the restored state to `useSSRInitialState(state, firebaseApp, app)` before mounting. For component bindings, VueFire registers the prefetch hook. For other bindings, [wait for pending reads](#Usage-outside-of-components).

## SSR with Vitesse

When doing SSR (Server Side Rendering) you want to wait for the data on the server to serialize it and retrieve it on the client side where it will displayed. VueFire already waits for the data for you if you use the composables within components:

<FirebaseExample>

```vue
<script setup>
import { ref as dbRef } from 'firebase/database'
import { useDatabaseObject, useDatabase } from 'vuefire'

const db = useDatabase()
// automatically waits for the data to be loaded on the server
const quizResults = useDatabaseObject(dbRef(db, 'quizzes/' + quizId))
</script>
```

```vue
<script setup>
import { doc, getDoc } from 'firebase/firestore'
import { useDocument, useFirestore } from 'vuefire'

const db = useFirestore()
// automatically waits for the data to be loaded on the server
const quizResults = useDocument(doc(db, 'quizzes', quizId))
</script>
```

</FirebaseExample>

You only need to escape and serialize the data to the client and handle state hydration. This depends on what you are using to do SSR but should look similar to this example using [the Vitesse template](https://github.com/antfu/vitesse):

Add a `src/modules/vuefire.ts` (or `.js`) file:

```ts
// src/modules/vuefire.ts
import { initializeApp } from 'firebase/app'
import { VueFire, useSSRInitialState } from 'vuefire'
import type { UserModule } from '~/types'

export const install: UserModule = ({ isClient, initialState, app }) => {
  const firebaseApp = initializeApp({
    // your config
  })

  app.use(VueFire, { firebaseApp })

  if (isClient) {
    // reuse the initial state on the client
    useSSRInitialState(initialState.vuefire, firebaseApp, app)
  } else {
    // on the server we ensure all the data is retrieved in this object
    initialState.vuefire = useSSRInitialState(
      // let `useSSRInitialState` create the initial object for us
      undefined,
      firebaseApp,
      app,
    )
  }
}
```

VueFire uses the current Vue app in component setup and inside `app.runWithContext()`. Outside those contexts, pass the request's Vue app to `useSSRInitialState(state, firebaseApp, app)` and `await usePendingPromises(firebaseApp, app)`. Existing calls with only the Firebase app still work after a single VueFire installation in runtimes with `WeakRef`. On the server, once multiple Vue apps share that Firebase app, VueFire requires an explicit app or a Vue context to avoid mixing requests. In the browser, these calls use the most recently installed app.

Note that by default, vite-ssg (used by Vitesse) uses `JSON.stringify()` to serialize the state, which is faster but doesn't support Firestore value types like `Timestamp`, `GeoPoint`, `Bytes`, `VectorValue`, and Firebase 13 BSON values, and also exposes your application to some attacks **if your data comes from the user**. You can use a custom `transformState` function to handle this:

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

::: tip
This is handled out of the box with the [`nuxt-vuefire` plugin in Nuxt projects](../nuxt/ssr.md).
:::

Web Security is a broad topic that we cannot cover here. We recommend you to read these resources to dive deeper:

- [State Serialization in vite-ssg](https://github.com/antfu/vite-ssg#state-serialization)
- [SSR Best practices for Vue.js](https://vuejs.org/guide/best-practices/security.html#server-side-rendering-ssr)

## Manual SSR keys

VueFire automatically infers an SSR key based on the path of the document or collection whenever possible. This means there are some scenarios where **you have to provide a manual `ssrKey`**:

- When using Firestore Queries
- When binding the same document multiple times

In these scenarios, provide the `ssrKey` as a second argument to `useDocument()`, `useCollection()`, etc:

<FirebaseExample>

```ts
useDatabaseList(queryRef, { ssrKey: 'my-quiz' })
```

```ts
useCollection(queryRef, { ssrKey: 'my-quiz' })
```

</FirebaseExample>

## Usage outside of components

If you are using VueFire composables outside of components, e.g. using `useDocument()` within a [Pinia](https://pinia.vuejs.org) store, you need to manually wait for the data to be loaded on the server as VueFire cannot call `onServerPrefetch()` for you and you will have to manually call it yourself. VueFire exposes a function to retrieve all pending promises created by the different composables (`useDocument()`, `useDatabaseObject()`, etc). You will need to use it inside of **any component that uses the data**:

```vue
<script setup>
import { onServerPrefetch } from 'vue'
import { useQuizStore } from '~/stores/quiz'
import { usePendingPromises } from 'vuefire'

// this store internally calls `useDocument()` when created
const quizStore = useQuizStore()

// `useDocument()` has been called within `useQuizStore()` but this component isn't aware of it
onServerPrefetch(() => usePendingPromises())
</script>
```

While the recommended approach is to use `onServerPrefetch()`, another possibility is to [use `<Suspense>`](https://vuejs.org/guide/built-ins/suspense.html#suspense) to be able to use `await` within `setup()`:

```vue
<script setup>
import { useQuizStore } from '~/stores/quiz'
import { usePendingPromises } from 'vuefire'

// this store internally calls `useDocument()` when created
const quizStore = useQuizStore()

// since `useDocument()` has been called
await usePendingPromises()
</script>
```

<!--
TODO: implement

## Exclude from hydration

You can exclude data from hydration by passing `false` to the `ssrKey` option. This is useful when there is no point in waiting for the data to be fetched on the server, e.g. when the data is not being rendered on the server.

```ts
useDocument(..., { ssrKey: false })
useDatabaseList(..., { ssrKey: false })
// etc
```

This only works if you avoid rendering on server these documents or collections. **If you still render them on the server, you will get a hydration error on client**.

-->

<!-- TODO: I wonder if we could attach effect scopes to applications so `onServerPrefetch()` is still awaited when attached -->

<!--

## Vue Router Data Loaders

Get the data once only on server

```vue
<script lang="ts">
export const useUserList = defineLoader(async () => {
  const { data: users, promise } = useCollection(collection(db, 'users'), { once: true })
  await promise.value
  // or
  // const users = await useCollectionOnce(collection(db, 'users'))
  return users
})
</script>

<script setup lang="ts">
const { data: users } = useUserList()
</script>
```

-->
