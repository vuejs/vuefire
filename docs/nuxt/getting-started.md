---
description: Install nuxt-vuefire, configure Firebase and render a live todo list with Firestore or Realtime Database in a Nuxt page.
---

# Getting Started with Nuxt

The Nuxt module initializes Firebase, registers VueFire and auto-imports VueFire composables. If you use Vue without Nuxt, follow the [Vue setup guide](/guide/getting-started.md).

New to Firebase? [Try the emulators](./emulators.md) with a demo project. Updating an existing app? Follow the [1.2 upgrade checklist](./upgrading.md).

## Installation

Use **Nuxt 3.6.2 or newer** (including Nuxt 4).

<!-- stable -->
The published `nuxt-vuefire@1.2.0` declares Nuxt 3.1.0 as its minimum, so check your Nuxt version directly.
<!-- end -->

Install **Node.js 22 or newer** and check your Nuxt release’s Node.js requirements too.

If Nuxt is below the minimum declared by the installed module, it disables VueFire and logs "Module `vuefire` is disabled". An explicit import such as `import { useCurrentUser } from '#imports'` can then fail the build.

<!-- stable -->
Install the module with VueFire and the Firebase JS SDK in your Nuxt project.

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
<!-- end -->

<!-- next -->
For **Nuxt VueFire 1.3 (unreleased)**, [build the VueFire archive](../guide/getting-started.md#Installation) first. In the same checkout, build the Nuxt module.

```sh
pnpm -C packages/nuxt run build
pnpm -C packages/nuxt pack
```

In your Nuxt project, replace both paths with the generated archives’ paths.

```sh
npm install firebase ./vuefire.tgz ./nuxt-vuefire.tgz
```
<!-- end -->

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

Nuxt VueFire requires VueFire 3.3 or newer. It supports `firebase` `^9.0.0 || ^10.0.0 || ^11.1.0 || ^12.0.0 || ^13.0.0` and `firebase-admin` `^11.3.0 || ^12.2.0 || ^13.0.1 || ^14.0.0`.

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

### Use Realtime Database instead

Add `databaseURL` to `vuefire.config` and follow the [Realtime Database example](./realtime-data.md#Read-a-Realtime-Database-list). You can use both databases in the same app.

## Server features

### Configuring the Admin SDK

To identify users during SSR, configure Admin SDK credentials or run the [emulators](./emulators.md).

<!-- stable -->
With `nuxt-vuefire@1.2.0`, provide credentials or emulators whenever SSR and `auth` are both enabled.
<!-- end -->

<!-- next -->
In `nuxt-vuefire` 1.3 (unreleased), without either, the server renders anonymously and sign-in works in the browser.
<!-- end -->

On Firebase App Hosting,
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

For local development, [run the emulators](./emulators.md) or [provide server credentials](./environment-variables.md#Admin-SDK). Keep credentials outside the public web app configuration.

### Additional configuration

Enable [Auth](./auth.md) to track sign-in and [App Check](./app-check.md) to attest requests. The [configuration reference](./configuration.md) explains which settings apply in the browser and which require a server.

## Auto imports

Nuxt auto-imports `useFirestore()` and `useCollection()`, so you can omit the import from `vuefire` in the example above. Keep the `collection` import from `firebase/firestore`.

See [all auto-imports](./configuration.md#Auto-imports), including Nuxt's request-aware user helpers.

## Next steps

- [Filter and add todos](./realtime-data.md) or [upload a file](./storage.md).
- [Protect an account page](./auth.md#Protect-a-route) and [render it on the server](./ssr.md).
- [Prepare a deployment](./deployment.md) and [check environment variables](./environment-variables.md).

For a complete example, try the [Spark plan starter](https://github.com/posva/nuxt--vuefire-example-spark-plan) or the [Blaze plan starter](https://github.com/posva/nuxt--vuefire-example-blaze-plan).
