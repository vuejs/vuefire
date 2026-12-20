---
description: Install VueFire in a Vue app, register Firebase and display a live todo list from Firestore or Realtime Database.
---

# Getting Started with Vue

This guide connects a Vue app to Firebase and displays a list of todos. **Using Nuxt?** Follow the [Nuxt setup guide](/nuxt/getting-started.md) instead. The Nuxt module registers VueFire for you.

To try the examples without a live Firebase project, [start the local emulators](/cookbook/prototyping.md).

## Installation

Install VueFire and the modular Firebase JS SDK in your Vue project. VueFire supports Vue 2.7 and Vue 3.2+ with Firebase 9–13.

<!-- stable -->
::: code-group

```sh [pnpm]
pnpm i vuefire firebase
```

```sh [yarn]
yarn add vuefire firebase
```

```sh [npm]
npm i vuefire firebase
```

:::
<!-- end -->

<!-- next -->
To try **VueFire 3.4 (unreleased)**, run these commands in a [VueFire checkout](https://github.com/vuejs/vuefire) with Node.js 24 and pnpm.

```sh
pnpm install --frozen-lockfile
pnpm run build
pnpm pack
```

In your Vue project, replace the example path with the generated archive’s path.

```sh
npm install firebase ./vuefire.tgz
```
<!-- end -->

## Usage

### Setup

[Register a web app in your Firebase project](https://firebase.google.com/docs/web/setup#register-app). Copy its Firebase configuration object into `src/firebase.js`, replacing the example values below.

```js
// src/firebase.js
import { initializeApp } from 'firebase/app'

export const firebaseApp = initializeApp({
  apiKey: '...',
  authDomain: '...',
  projectId: '...',
  appId: '...',
})
```

In Vue 3, register VueFire before mounting your app. If you use Vue 2.7, follow the [Vue 2 setup](#Vue-2) instead.

```js{3,4,7}
// src/main.js
import { createApp } from 'vue'
import { VueFire } from 'vuefire'
import { firebaseApp } from './firebase'
import App from './App.vue'

createApp(App).use(VueFire, { firebaseApp }).mount('#app')
```

You can now call `useFirestore()` or `useDatabase()` in your components. Add [Authentication](./auth.md) or [App Check](./app-check.md) modules only if your app needs them.

#### Vue 2

Install `vue-demi` directly because the app imports it. If your package manager skips install scripts, run `npx vue-demi-switch 2.7` after installation.

::: code-group

```sh [pnpm]
pnpm add vue-demi
```

```sh [yarn]
yarn add vue-demi
```

```sh [npm]
npm install vue-demi
```

:::

For Vue 2.7, use `createApp()` from `vue-demi` and call `VueFire` directly on the returned app. In Vue 2, `app.use()` delegates to the global `Vue.use()` and loses the individual app's injection context. This can cause a named Firebase app to fall back to the default app.

```ts{1,7-8}
import { createApp, h } from 'vue-demi'
import { VueFire } from 'vuefire'
import App from './App.vue'
import { firebaseApp } from './firebase'

// Vue 2 makes provided values available to children of the root.
const app = createApp({ render: () => h(App) })
VueFire(app, { firebaseApp })
app.mount('#app')
```

### Composition API

#### Collections/Lists

Choose [Cloud Firestore or Realtime Database](https://firebase.google.com/docs/database/rtdb-vs-firestore). VueFire supports both. Use the buttons above the code to switch examples.

- **Firestore** <FirestoreLogo height="24" style="display: inline; fill: currentColor;" /> — [Create a database](https://firebase.google.com/docs/firestore/quickstart), then add a document to the `todos` collection with a string field named `text` and the value `Buy milk`.
- **Realtime Database** <RtdbLogo width="24" style="display: inline; fill: currentColor;" /> — [Create a database](https://firebase.google.com/docs/database/web/start), include its `databaseURL` in `src/firebase.js`, and set `todos/first/text` to `Buy milk`.

Make sure your app has permission to read `todos`. Replace the contents of `src/App.vue` with the example for your database.

<FirebaseExample>

```vue
<script setup>
import { ref as dbRef } from 'firebase/database'
import { useDatabase, useDatabaseList } from 'vuefire'

const db = useDatabase()
const { data: todos, pending, error } = useDatabaseList(dbRef(db, 'todos'))
</script>

<template>
  <p v-if="error">
    Could not load todos. Check your connection and database read permissions.
  </p>
  <p v-else-if="pending">Loading todos…</p>
  <p v-else-if="!todos.length">No todos yet.</p>
  <ul v-else>
    <li v-for="todo in todos" :key="todo.id">{{ todo.text }}</li>
  </ul>
</template>
```

<!--@include: ../../README.md#firestore-todos-->

</FirebaseExample>

Run your app. You should see **Buy milk**. Change the text in the Firebase console to **Buy oat milk** and watch the list update without refreshing the page.

If the list stays empty, [check the data source and permissions](./troubleshooting.md). Next, [write a todo](./writing-data.md) or [filter the list](./querying.md).

Both composables return a readonly array ref. VueFire manages the subscription and stops listening when the component unmounts. Use the Firebase SDK to write data.

- [Firestore Documentation](https://firebase.google.com/docs/firestore/manage-data/add-data)
- [Realtime Database Documentation](https://firebase.google.com/docs/database/web/read-and-write)

#### Documents/Objects

Similarly, you can retrieve a reactive document (Firestore) or object (Realtime Database) with the `useDocument()`/`useDatabaseObject()` composable:

<FirebaseExample>

```vue
<script setup>
import { useDatabase, useDatabaseObject } from 'vuefire'
import { ref as dbRef } from 'firebase/database'

const settings = useDatabaseObject(dbRef(useDatabase(), 'settings/some_id'))
</script>
```

```vue
<script setup>
import { useDocument, useFirestore } from 'vuefire'
import { doc } from 'firebase/firestore'

const settings = useDocument(doc(useFirestore(), 'settings', 'some_id'))
</script>
```

</FirebaseExample>

The `settings` ref updates when the document or object changes.

If you want to change the data, you should use the Firebase API (e.g. `setDoc()`, `updateDoc()`, `set()` etc) to update the data:

- [Firestore Documentation](https://firebase.google.com/docs/firestore/manage-data/add-data)
- [Realtime Database Documentation](https://firebase.google.com/docs/database/web/read-and-write)

### Options API

<!-- stable -->
With VueFire 3.3.0, the Options API examples below require Vue 3.3 or later. On Vue 2.7 or Vue 3.2, use the [Composition API](#Composition-API) for database bindings.
<!-- end -->

<!-- next -->
**VueFire 3.4 (unreleased)**

The Options API setup below uses Vue 3. For [Vue 2.7](./getting-started.md#Vue-2), import `createApp` from `vue-demi` and pass the database modules to `VueFire(app, options)`.
<!-- end -->

If you prefer the [Options API](./options-api-realtime-data.md), add the module for your database when you register VueFire.

<FirebaseExample>

```js{2,9}
import { createApp } from 'vue'
import { VueFire, VueFireDatabaseOptionsAPI } from 'vuefire'
import { firebaseApp } from './firebase'
import App from './App.vue'

const app = createApp(App)
app.use(VueFire, {
  firebaseApp,
  modules: [VueFireDatabaseOptionsAPI()],
})
app.mount('#app')
```

```js{2,9}
import { createApp } from 'vue'
import { VueFire, VueFireFirestoreOptionsAPI } from 'vuefire'
import { firebaseApp } from './firebase'
import App from './App.vue'

const app = createApp(App)
app.use(VueFire, {
  firebaseApp,
  modules: [VueFireFirestoreOptionsAPI()],
})
app.mount('#app')
```

</FirebaseExample>

### Which API should I use?

We recommend the Composition API for new projects. It works well with TypeScript and needs no extra VueFire modules. Continue with [Realtime Data](./realtime-data.md) to learn how to bind queries and react to changes in the data source.
