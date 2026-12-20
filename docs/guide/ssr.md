---
description: Render Firebase data on the server in Vue, wait for pending bindings and hydrate the client with the initial state.
---

# Server Side Rendering (SSR)

:::tip
Using Nuxt? The [Nuxt SSR guide](/nuxt/ssr.md) covers automatic hydration, query keys and signed-in pages. The manual integration below is for other Vue setups.
:::

## Request isolation in VueFire 3.3

Create a Vue app for each request. A Firebase app can be shared, but each Vue app owns its pending reads, initial state and current user. Install VueFire before registering bindings. Keep request data out of module-level refs.

For manual integrations, call `useSSRInitialState(undefined, firebaseApp, app)` before rendering. Serialize the populated state with your framework's safe serializer. On the client pass the restored state to `useSSRInitialState(state, firebaseApp, app)` before mounting. For component bindings, VueFire registers the prefetch hook. For other bindings, [wait for pending reads](#Usage-outside-of-components).

## SSR with Vitesse

Vue waits for component bindings during server rendering. Both examples read a quiz document and let VueFire register the prefetch hook.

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

## Smaller Firestore client bundles

<!-- stable -->
With VueFire 3.3, keep the serialization setup above.
<!-- end -->

<!-- next -->
**Starting with VueFire 3.4 (unreleased)**, if you use the `devalue` helpers, add `VueFireVite()` to the plugins in `vite.config.ts`. It lets Vite drop unused Firestore exports from production client builds. If the SDK exports cannot be determined, VueFire keeps the existing lookup.

```ts
import { defineConfig } from 'vite'
import { VueFireVite } from 'vuefire/vite'

export default defineConfig({
  plugins: [VueFireVite()],
})
```

With `nuxt-vuefire` 1.3 (unreleased) and VueFire 3.4, Nuxt adds the plugin automatically when Firestore payloads are enabled.
<!-- end -->

## Manual SSR keys

VueFire automatically infers an SSR key based on the path of the document or collection whenever possible. This means there are some scenarios where **you have to provide a manual `ssrKey`**:

- When using queries. A Firestore query has no path, and a Realtime Database query shares its path with every other query on the same data.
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

Use a distinct `ssrKey` for each different source within the same Firebase service and SSR request. For example, give two filtered queries the keys `open-quizzes` and `closed-quizzes`. Reuse each key on the client. If both queries share a key, both bindings can hydrate with the same result, or a permission error can clear the shared value.

<!-- next -->
**Starting with VueFire 3.4 (unreleased)**, VueFire warns in development when it detects different Firestore or Realtime Database sources sharing a key among pending SSR reads.
<!-- end -->

## Usage outside of components

When a [Pinia](https://pinia.vuejs.org) store owns the binding, expose a function that returns its current promise. Each component that displays the quiz can wait for the same read. `usePendingPromises()` consumes the request’s pending list, so a second component could otherwise render too early.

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

While the recommended approach is to use `onServerPrefetch()`, another possibility is to [use `<Suspense>`](https://vuejs.org/guide/built-ins/suspense.html#suspense) to be able to use `await` within `setup()`:

```vue
<script setup>
import { useQuizStore } from '~/stores/quiz'

const quizStore = useQuizStore()
await quizStore.waitForQuiz()
</script>
```
