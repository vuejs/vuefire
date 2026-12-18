<p align="center">
  <a href="https://vuefire.vuejs.org" target="_blank" rel="noopener noreferrer">
    <img width="100" src="https://vuefire.vuejs.org/logo.svg" alt="VueFire logo">
  </a>
</p>
<br/>
<p align="center">
  <a href="https://npmjs.com/package/vuefire"><img src="https://badgen.net/npm/v/vuefire?label=vuefire" alt="VueFire on npm"></a>
  <a href="https://npmjs.com/package/nuxt-vuefire"><img src="https://badgen.net/npm/v/nuxt-vuefire?label=nuxt-vuefire" alt="Nuxt VueFire on npm"></a>
  <a href="https://github.com/vuejs/vuefire/actions/workflows/ci.yml"><img src="https://github.com/vuejs/vuefire/actions/workflows/ci.yml/badge.svg?branch=main" alt="Tests on main"></a>
  <a href="https://codecov.io/gh/vuejs/vuefire"><img src="https://codecov.io/gh/vuejs/vuefire/graph/badge.svg?token=CSDk1ePUQc" alt="Code coverage"></a>
</p>
<br/>

# VueFire

Official Firebase bindings for Vue.js. Bind a Firestore collection or a Realtime Database list to a Vue ref. VueFire updates the ref when data changes and stops listening when your component unmounts.

## Get started

Choose the setup for your app. Both examples use the [web app configuration from the Firebase console](https://firebase.google.com/docs/web/setup#register-app). Replace the example values with yours. Keep Admin SDK credentials out of this configuration.

### Vue 3

```sh
npm install firebase vuefire
```

Register VueFire before mounting the app. For Vue 2.7, follow the [Vue 2 setup](https://vuefire.vuejs.org/guide/getting-started.html#Vue-2).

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

```js
// src/main.js
import { createApp } from 'vue'
import { VueFire } from 'vuefire'
import { firebaseApp } from './firebase'
import App from './App.vue'

createApp(App).use(VueFire, { firebaseApp }).mount('#app')
```

### Nuxt

Use [Nuxt 3.6.2 or newer](https://vuefire.vuejs.org/nuxt/getting-started.html#Installation) (including Nuxt 4) and Node.js 22 or newer. The module initializes Firebase and registers VueFire for you.

```sh
npm install firebase vuefire nuxt-vuefire
```

For server-side rendering, enabled by default, also install the [server dependencies](https://vuefire.vuejs.org/nuxt/ssr.html). Skip this command if you use `ssr: false`.

```sh
npm install firebase-admin firebase-functions @firebase/app-types
```

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  modules: ['nuxt-vuefire'],
  vuefire: {
    config: {
      apiKey: '...',
      authDomain: '...',
      projectId: '...',
      appId: '...',
    },
  },
})
```

## Listen to a Firestore collection

[Create a Firestore database](https://firebase.google.com/docs/firestore/quickstart) and add a document to the `todos` collection with a string field `text` set to `Buy milk`. Make sure your app can read the collection. To try this locally, use the [Vue](https://vuefire.vuejs.org/cookbook/prototyping.html) or [Nuxt](https://vuefire.vuejs.org/nuxt/emulators.html) emulator guide.

Put this component in `src/App.vue` for Vue, `app/app.vue` for Nuxt 4, or `app.vue` for Nuxt 3.

<!-- #region firestore-todos -->

```vue
<script setup>
import { collection } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

const db = useFirestore()
const { data: todos, pending, error } = useCollection(collection(db, 'todos'))
</script>

<template>
  <p v-if="error">
    Could not load todos. Check your connection and Firestore read permissions.
  </p>
  <p v-else-if="pending">Loading todos…</p>
  <p v-else-if="!todos.length">No todos yet.</p>
  <ul v-else>
    <li v-for="todo in todos" :key="todo.id">{{ todo.text }}</li>
  </ul>
</template>
```

<!-- #endregion firestore-todos -->

Run `npm run dev` and open the app. Change `Buy milk` to `Buy oat milk` in the Firebase console or emulator UI. The list updates without a page refresh. To write data from your app, use the [Firebase SDK](https://firebase.google.com/docs/firestore/manage-data/add-data).

## Explore VueFire

- [Realtime data](https://vuefire.vuejs.org/guide/realtime-data.html) covers Firestore, Realtime Database and nested document references.
- [Authentication](https://vuefire.vuejs.org/guide/auth.html) and [Cloud Storage](https://vuefire.vuejs.org/guide/storage.html) provide reactive user and file state.
- [Options API](https://vuefire.vuejs.org/guide/options-api-realtime-data.html) bindings are available alongside the Composition API. You can also use Vue refs with Pinia or Vuex.

VueFire supports Vue 2.7 and Vue 3.2+ with the modular Firebase JS SDK (9–13). Both VueFire and Nuxt VueFire are stable. See the [VueFire Roadmap 2027](https://github.com/vuejs/vuefire/issues/1701) for future plans.

## Examples

- [Vite Demo](https://github.com/posva/vuefire-vite-example)
- [Nuxt demo - Spark Plan](https://github.com/posva/nuxt--vuefire-example-spark-plan)
- [Nuxt demo - Blaze Plan](https://github.com/posva/nuxt--vuefire-example-blaze-plan)

## Help me keep working on this project 💚

- [Become a Sponsor on GitHub](https://github.com/sponsors/posva)
- [One-time donation via PayPal](https://paypal.me/posva)

<!--sponsors start-->

<h4 align="center">Silver Sponsors</h4>
<p align="center">
    <a href="https://route4me.com" target="_blank" rel="noopener noreferrer">
    <picture>
      <source srcset="https://posva-sponsors.pages.dev/logos/route4me.png" media="(prefers-color-scheme: dark)" height="42px" alt="Route Optimizer and Route Planner Software" />
      <img src="https://posva-sponsors.pages.dev/logos/route4me.png" height="42px" alt="Route Optimizer and Route Planner Software" />
    </picture>
  </a>
    <a href="https://www.prefect.io/" target="_blank" rel="noopener noreferrer">
    <picture>
      <source srcset="https://posva-sponsors.pages.dev/logos/prefectlogo-dark.svg" media="(prefers-color-scheme: dark)" height="42px" alt="Prefect" />
      <img src="https://posva-sponsors.pages.dev/logos/prefectlogo-light.svg" height="42px" alt="Prefect" />
    </picture>
  </a>
    <a href="https://www.vuemastery.com/" target="_blank" rel="noopener noreferrer">
    <picture>
      <source srcset="https://posva-sponsors.pages.dev/logos/vuemastery-dark.png" media="(prefers-color-scheme: dark)" height="42px" alt="VueMastery" />
      <img src="https://posva-sponsors.pages.dev/logos/vuemastery-light.svg" height="42px" alt="VueMastery" />
    </picture>
  </a>
</p>

<h4 align="center">Bronze Sponsors</h4>
<p align="center">
    <a href="https://storyblok.com" target="_blank" rel="noopener noreferrer">
    <picture>
      <source srcset="https://posva-sponsors.pages.dev/logos/storyblok.png" media="(prefers-color-scheme: dark)" height="26px" alt="Storyblok" />
      <img src="https://posva-sponsors.pages.dev/logos/storyblok.png" height="26px" alt="Storyblok" />
    </picture>
  </a>
    <a href="https://ui.nuxt.com/pro" target="_blank" rel="noopener noreferrer">
    <picture>
      <source srcset="https://posva-sponsors.pages.dev/logos/nuxt-dark.svg" media="(prefers-color-scheme: dark)" height="26px" alt="Nuxt UI Pro Templates" />
      <img src="https://posva-sponsors.pages.dev/logos/nuxt-light.svg" height="26px" alt="Nuxt UI Pro Templates" />
    </picture>
  </a>
    <a href="https://www.vuejs.de" target="_blank" rel="noopener noreferrer">
    <picture>
      <source srcset="https://avatars.githubusercontent.com/u/4183726?u=6b50a8ea16de29d2982f43c5640b1db9299ebcd1&v=4" media="(prefers-color-scheme: dark)" height="26px" alt="Antony Konstantinidis" />
      <img src="https://avatars.githubusercontent.com/u/4183726?u=6b50a8ea16de29d2982f43c5640b1db9299ebcd1&v=4" height="26px" alt="Antony Konstantinidis" />
    </picture>
  </a>
    <a href="https://stormier.ninja" target="_blank" rel="noopener noreferrer">
    <picture>
      <source srcset="https://avatars.githubusercontent.com/u/2486424?u=7b0c73ae5d090ce53bf59473094e9606fe082c59&v=4" media="(prefers-color-scheme: dark)" height="26px" alt="Stanislas Ormières" />
      <img src="https://avatars.githubusercontent.com/u/2486424?u=7b0c73ae5d090ce53bf59473094e9606fe082c59&v=4" height="26px" alt="Stanislas Ormières" />
    </picture>
  </a>
</p>

<!--sponsors end-->

## Related

- [Firebase Web Docs](https://firebase.google.com/docs/web/setup)
  - [Realtime database](https://firebase.google.com/docs/database/)
  - [Cloud Firestore](https://firebase.google.com/docs/firestore/)

## License

[MIT](http://opensource.org/licenses/MIT)
