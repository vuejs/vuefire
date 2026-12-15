# Getting Started with Nuxt

The Nuxt module initializes Firebase, registers VueFire and auto-imports VueFire composables. If you use Vue without Nuxt, follow the [Vue setup guide](/guide/getting-started.md).

## Installation

Use Node.js 22 or newer. Install the module with VueFire and the Firebase JS SDK in your Nuxt project.

::: code-group

```sh [pnpm]
pnpm add firebase vuefire nuxt-vuefire
```

```sh [yarn]
yarn add firebase vuefire nuxt-vuefire
```

```sh [npm]
npm install firebase vuefire nuxt-vuefire
```

:::

For [server-side rendering](./ssr.md) (enabled by default), also install the Admin SDK and its peer dependencies. Skip this step if you set `ssr: false`.

::: code-group

```sh [pnpm]
pnpm install firebase-admin firebase-functions @firebase/app-types
```

```sh [yarn]
yarn add firebase-admin firebase-functions @firebase/app-types
```

```sh [npm]
npm install firebase-admin firebase-functions @firebase/app-types
```

:::

Nuxt VueFire 1.2 requires VueFire 3.3 or newer. It supports `firebase` `^9.0.0 || ^10.0.0 || ^11.1.0 || ^12.0.0 || ^13.0.0` and `firebase-admin` `^11.3.0 || ^12.2.0 || ^13.0.1 || ^14.0.0`.

## Configuration

[Register a web app in Firebase](https://firebase.google.com/docs/web/setup#register-app). Add `nuxt-vuefire` to `modules` in `nuxt.config.ts` and replace the example values in `vuefire.config` with your web app configuration. Keep Admin SDK credentials out of this public configuration.

```ts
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

### Listen to a Firestore collection

[Create a Firestore database](https://firebase.google.com/docs/firestore/quickstart) and add a document to the `todos` collection. Set its `text` field to the string `Buy milk`. Make sure your app has permission to read the collection.

In a new Nuxt app, replace the welcome screen in `app/app.vue` (`app.vue` in Nuxt 3) with this component.

<!--@include: ../../README.md#firestore-todos-->

Run `npm run dev` and open the app. Change **Buy milk** to **Buy oat milk** in the Firebase console. The list should update without refreshing the page.

### Configuring the Admin SDK

Server-side authentication needs Admin SDK credentials. On Firebase App Hosting,
set `vuefire.useRole` to `true` to enable the server plugins with the runtime service
account. Leave `GOOGLE_APPLICATION_CREDENTIALS` unset to use application default
credentials. This option does not grant permissions to the account.

```ts
export default defineNuxtConfig({
  vuefire: {
    useRole: true,
    auth: { enabled: true, sessionCookie: true },
    // Keep your Firebase config here.
  },
})
```

In local development it's more convenient to put the `service-account.json` file alongside other files and refer to its path in the environment variable:

```txt
GOOGLE_APPLICATION_CREDENTIALS=service-account.json
```

:::tip
This service account file contains sensitive information and should **not be committed to your repository**. Make sure to exclude it from your version control system:

```sh
echo service-account.json >> .gitignore
```

:::

### Additional configuration

If you are using the [Authentication](https://firebase.google.com/docs/auth) module or [AppCheck](https://firebase.google.com/docs/app-check#web), make sure to enable them as well:

```ts{5-7,8-13}
export default defineNuxtConfig({
  // ...
  vuefire: {
    // ensures the auth module is enabled
    auth: {
      enabled: true
    },
    appCheck: {
      // Allows you to use a debug token in development
      debug: process.env.NODE_ENV !== 'production',
      isTokenAutoRefreshEnabled: true,
      provider: 'ReCaptchaV3',
      // Find the instructions in the Firebase documentation, link above
      key: '...',
    },
  },
})
```

## Auto imports

Nuxt auto-imports `useFirestore()` and `useCollection()`, so you can omit the import from `vuefire` in the example above. Keep the `collection` import from `firebase/firestore`.

For a complete example, try the [Spark plan starter](https://github.com/posva/nuxt--vuefire-example-spark-plan) or the [Blaze plan starter](https://github.com/posva/nuxt--vuefire-example-blaze-plan).
