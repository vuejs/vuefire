<h1 align="center">
  <a href="https://vuefire.vuejs.org/">
    <picture>
      <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="./.github/assets/mobile-dark.png">
      <source media="(max-width: 600px)" srcset="./.github/assets/mobile-light.png">
      <source media="(prefers-color-scheme: dark)" srcset="./.github/assets/banner-dark.png">
      <img width="900" src="./.github/assets/banner-light.png" alt="VueFire — Official Firebase bindings for Vue and Nuxt">
    </picture>
  </a>
</h1>

<p align="center">
  <a href="https://npmjs.com/package/vuefire"><img height="18" src="https://badgen.net/npm/v/vuefire?label=vuefire" alt="VueFire on npm"></a>
  <a href="https://npmjs.com/package/nuxt-vuefire"><img height="18" src="https://badgen.net/npm/v/nuxt-vuefire?label=nuxt-vuefire" alt="Nuxt VueFire on npm"></a>
  <br>
  <a href="https://npm.chart.dev/vuefire"><img height="18" src="https://badgen.net/npm/dm/vuefire?label=vuefire%E2%86%93" alt="Monthly npm downloads for vuefire"></a>
  <a href="https://npm.chart.dev/nuxt-vuefire">
    <picture>
      <source media="(max-width: 359px)" srcset="https://badgen.net/npm/dm/nuxt-vuefire?label=nuxt%E2%86%93">
      <img height="18" src="https://badgen.net/npm/dm/nuxt-vuefire?label=nuxt-vuefire%E2%86%93" alt="Monthly npm downloads for nuxt-vuefire">
    </picture>
  </a>
  <br>
  <a href="https://github.com/vuejs/vuefire/actions/workflows/ci.yml"><img height="18" src="https://github.com/vuejs/vuefire/actions/workflows/ci.yml/badge.svg?branch=main" alt="Tests on main"></a>
  <a href="https://codecov.io/gh/vuejs/vuefire">
    <picture>
      <source media="(max-width: 359px)" srcset="https://img.shields.io/codecov/c/github/vuejs/vuefire?label=cov">
      <img height="18" src="https://codecov.io/gh/vuejs/vuefire/graph/badge.svg?token=CSDk1ePUQc" alt="Code coverage">
    </picture>
  </a>
  <a href="https://github.com/vuejs/vuefire/actions/workflows/docs.yml"><img height="18" src="https://img.shields.io/github/actions/workflow/status/vuejs/vuefire/docs.yml?branch=main&amp;label=docs" alt="Documentation build and deployment on main"></a>
</p>

<p align="center">
  <a href="https://vuefire.vuejs.org/guide/getting-started.html">Vue guide</a> ·
  <a href="https://vuefire.vuejs.org/nuxt/getting-started.html">Nuxt guide</a> ·
  <a href="https://vuefire.vuejs.org/api/">API reference</a> ·
  <a href="#examples">Examples</a> ·
  <a href="#sponsors">Sponsor</a>
</p>

VueFire keeps Vue and Nuxt components in sync with Firestore and Realtime Database. It updates a Vue ref when data changes and stops listening when your component unmounts.

This component shows a live count of documents in the `todos` collection.

```vue
<script setup>
import { collection } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

const todos = useCollection(collection(useFirestore(), 'todos'))
</script>

<template>
  <p>{{ todos.length }} todos</p>
</template>
```

Use the Firebase SDK to [add, update or delete todos](https://vuefire.vuejs.org/guide/writing-data.html). VueFire picks up the changes automatically.

## Get started

Install the packages for your framework, then expand the setup instructions. Replace the example values with your [Firebase web app configuration](https://firebase.google.com/docs/web/setup#register-app). Keep Admin SDK credentials out of this public configuration.

### Vue 3

```sh
npm install firebase vuefire
```

<details>
<summary>Initialize Firebase and register VueFire in Vue 3</summary>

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

</details>

VueFire supports Vue 3.2+ and [Vue 2.7](https://vuefire.vuejs.org/guide/getting-started.html#Vue-2) with the modular Firebase JS SDK (9–13).

### Nuxt

```sh
npm install firebase vuefire nuxt-vuefire
```

For [server-side rendering](https://vuefire.vuejs.org/nuxt/ssr.html) (enabled by default), also install the server dependencies. Skip this command if you use `ssr: false`.

```sh
npm install firebase-admin firebase-functions @firebase/app-types
```

<details>
<summary>Configure the Nuxt module in <code>nuxt.config.ts</code></summary>

The module initializes Firebase, registers VueFire and auto-imports VueFire composables.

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

</details>

Use [Nuxt 3.6.2 or newer](https://vuefire.vuejs.org/nuxt/getting-started.html#Installation) (including Nuxt 4) and Node.js 22 or newer.

## Listen to a Firestore collection

Try this locally with the Firebase emulators for [Vue](https://vuefire.vuejs.org/cookbook/prototyping.html) or [Nuxt](https://vuefire.vuejs.org/nuxt/emulators.html), or [create a Firestore database](https://firebase.google.com/docs/firestore/quickstart).

1. Add a document to the `todos` collection. Set its `text` field to the string `Buy milk`.
2. Make sure your app has permission to read the collection.
3. Put this component in `src/App.vue` for Vue, `app/app.vue` for Nuxt 4, or `app.vue` for Nuxt 3.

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

Run `npm run dev` and open the app. Change `Buy milk` to `Buy oat milk` in the Firebase console or emulator UI. The list updates without a page refresh.

## Explore VueFire

| Task                                     | Vue                                                                 | Nuxt                                                               |
| ---------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Listen to Firestore or Realtime Database | [Realtime data](https://vuefire.vuejs.org/guide/realtime-data.html) | [Realtime data](https://vuefire.vuejs.org/nuxt/realtime-data.html) |
| Track the signed-in user                 | [Authentication](https://vuefire.vuejs.org/guide/auth.html)         | [Authentication](https://vuefire.vuejs.org/nuxt/auth.html)         |
| Upload files and show progress           | [Cloud Storage](https://vuefire.vuejs.org/guide/storage.html)       | [Cloud Storage](https://vuefire.vuejs.org/nuxt/storage.html)       |
| Render Firebase data on the server       | [Vue SSR](https://vuefire.vuejs.org/guide/ssr.html)                 | [Nuxt SSR](https://vuefire.vuejs.org/nuxt/ssr.html)                |

VueFire also supports the [Options API](https://vuefire.vuejs.org/guide/options-api-realtime-data.html). You can use VueFire refs with Pinia or Vuex.

## Examples

- [Vue with Vite](https://github.com/posva/vuefire-vite-example)
- [Nuxt with the Firebase Spark plan](https://github.com/posva/nuxt--vuefire-example-spark-plan)
- [Nuxt with the Firebase Blaze plan](https://github.com/posva/nuxt--vuefire-example-blaze-plan)

## Community and contributing

- [Ask a question](https://github.com/vuejs/vuefire/discussions) or share an idea in GitHub Discussions.
- [Report a bug](https://github.com/vuejs/vuefire/issues/new/choose) with a minimal reproduction.
- Read the [contributing guide](https://github.com/vuejs/vuefire/blob/main/.github/CONTRIBUTING.md) to set up the project and run the tests.

Both VueFire and Nuxt VueFire are stable. See the [VueFire 2027 roadmap](https://github.com/vuejs/vuefire/issues/1701) for planned work.

## Sponsors

Support VueFire’s development by sponsoring [@posva](https://github.com/sponsors/posva) or [@Tkkg1994](https://github.com/sponsors/Tkkg1994) on GitHub.

You can also [make a one-time donation to @posva via PayPal](https://paypal.me/posva).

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

## License

[MIT](https://github.com/vuejs/vuefire/blob/main/LICENSE) © 2016-present Eduardo San Martin Morote
