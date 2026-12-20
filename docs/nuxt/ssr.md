---
description: Load Firebase data during Nuxt server rendering, assign keys to queries and hydrate bindings for signed-in users.
---

# Server-side rendering in Nuxt

Use server-side rendering (SSR) when the first HTML response should include Firebase data. Nuxt VueFire registers the VueFire plugin for each Vue app and transfers the initial data to the browser. You can use the same component for server rendering and live updates.

## What runs where

1. During setup, `useDocument()` or `useCollection()` registers an initial read. Vue waits for component prefetch hooks before rendering.
2. Nuxt VueFire stores the initial state in the current request's payload. State and pending reads belong to that Vue app, even if requests share a Firebase app.
3. The browser hydrates the component from the payload and listens for updates. When you leave the page, VueFire stops the component's listeners.

With Nuxt VueFire 1.3 and VueFire 3.4 on servers with native `AsyncLocalStorage`, `useFirestore()` keeps the request’s Firebase app after `await` in Nuxt middleware and plugins. The auto-imported `useFirebaseApp()` needs the Nuxt context, which can be lost after `await`. For direct Firebase SDK calls, capture `const app = useFirebaseApp()` before the first `await` and pass it explicitly to `getFirestore(app)`. The default app can belong to a guest session.

Keep Nuxt's rich JSON payloads enabled. VueFire uses them to restore Firestore types in the browser. If a `Timestamp` loses its `toDate()` or `toMillis()` method after a page reload, check your [Nuxt version](./getting-started.md#Installation) and remove any `experimental.renderJsonPayloads: false` setting.

You do not need to call `useSSRInitialState()` or `usePendingPromises()` for these component bindings. Keep user-specific refs inside setup or a composable called from setup. A module-level ref can outlive the request.

## Choose an SSR key

VueFire can infer a key from a document path. Queries with different filters can share that path. Give each binding a stable, unique `ssrKey` when you use queries or bind the same source twice. Use the same keys on the server and in the browser.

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

Try this with the [todo data](./realtime-data.md#Filter-a-Firestore-collection). View the page source to check the initial counts. Then change a document's `done` field and watch the counts update in the browser.

## Browser-only data

If the server cannot read a user's data, move the binding into a child component and render that child inside [`<ClientOnly>`](https://nuxt.com/docs/4.x/api/components/client-only). Putting only the template inside `<ClientOnly>` still runs the parent component's setup on the server.

```vue
<template>
  <ClientOnly>
    <PrivateTodos />
    <template #fallback>Loading your todos…</template>
  </ClientOnly>
</template>
```

For a client-only app, set `ssr: false` at the top level of `nuxt.config.ts`. See [deployment options](./deployment.md) for static and hybrid routes.

## Signed-in pages

Browser persistence alone cannot identify the visitor on the initial HTTP request. To render a private page on the server, configure [session cookies](./auth.md#Session-Cookie) and the Admin SDK. A verified session lets the server sign in as the user. The user's Firebase Security Rules still apply to the web SDK.

Nuxt VueFire sends `Cache-Control: private, no-store` on pages rendered for a signed-in user. Avoid prerendering or sharing cached responses for personalized routes. Everything you render or serialize into the payload is available to the browser.

If data is missing after a reload, compare the [session response](./auth.md#Check-the-session-endpoint), read permissions and SSR keys. See the [core SSR guide](/guide/ssr.md) for bindings outside component setup.
