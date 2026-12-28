---
description: Configure the Nuxt VueFire module in nuxt.config.ts and choose which Firebase features to enable for your app.
---

# Module configuration

Register `nuxt-vuefire` once in `nuxt.config.ts`. Put the Firebase web app settings under `vuefire.config` and the features you want alongside it. If you are starting a project, [install the packages first](./getting-started.md#Installation).

```ts
export default defineNuxtConfig({
  modules: ['nuxt-vuefire'],
  vuefire: {
    config: {
      apiKey: '...',
      authDomain: '...',
      projectId: '...',
      appId: '...',
      databaseURL: '...',
      storageBucket: '...',
    },
    auth: true,
  },
})
```

Copy the values from your Firebase web app. Omit `databaseURL` and `storageBucket` if you do not use those services. The module makes `config` available to the browser. Keep service account credentials on the server.

## Choose the features you need

| Option | When to use it |
| --- | --- |
| `config` | Required. The module passes this object to `initializeApp()`. |
| `auth` | Enable [authentication](./auth.md) with `true` (default `false`). Authenticated SSR needs Admin credentials or emulators. |
| `auth.sessionCookie` | Enable [signed-in SSR](./auth.md#Session-Cookie) with an Auth options object. Disabled by default. |
| `appCheck` | Set a [provider and site key](./app-check.md) to initialize App Check. |
| `emulators` | [Discover running emulators](./emulators.md) in development. Set to `false` to opt out. |
| `useRole` | Enable server plugins with a [runtime service account](./environment-variables.md#Admin-SDK). Defaults to `false`. |
| `admin.options` | Pass server-only initialization options, such as `projectId`, to the Admin SDK. Configure credentials separately. |

See the [module option types](/api/nuxt-vuefire/interfaces/VueFireNuxtModuleOptions.md) for the complete signatures. Restart Nuxt after changing module options.

### Choose a Firestore database

With Nuxt VueFire 1.3, `useFirestore()` returns the `(default)` database. For a named database, use `firebase@9.23.0` or later and call `getFirestore(useFirebaseApp(), 'archive')` with `getFirestore` from `firebase/firestore`. If you use the emulator, connect that instance before reading or writing.

<!-- next -->
On `main` (unreleased, planned for Nuxt VueFire 1.4 and VueFire 3.5), set `vuefire.firestore.databaseId` in `nuxt.config.ts` to use `archive` on the server and in the browser.

```ts
export default defineNuxtConfig({
  modules: ['nuxt-vuefire'],
  vuefire: {
    config: { apiKey: '...', projectId: '...', appId: '...' },
    firestore: { databaseId: 'archive' },
  },
})
```

In component setup, `useFirestore()` now returns `archive` whether Nuxt auto-imports it or you import it from `vuefire`. Pass `databaseId` to override the setting for one call.

```ts
const archive = useFirestore()
const reports = useFirestore({ databaseId: 'reports' })
const primary = useFirestore({ databaseId: '(default)' })
```

The setting applies only to the Firebase app that Nuxt VueFire initializes. `useFirestore('shop')` still selects the app named `shop`. Direct calls to the Firebase SDK keep their usual defaults.

In a server-side `app:rendered` hook, `state.f` includes keys from `archive` and `(default)`. If both have the same key, reading it returns the `archive` value. `delete state.f.profile` removes the key from both caches.

If both caches contain `profile`, `delete state.f.profile.secret` changes only the object from `archive`. Remove nested fields from each relevant cache in `state.databases`. The server view `state.f` does not support `Object.defineProperty` or `Object.freeze`.

Use `delete state.f` on the registered store to remove all VueFire Firestore caches from `payload.vuefire`, including `reports`. Filter any copies your application stores elsewhere, for example in `useState`, separately. Deleting `f` on a plain copy has no such effect. If you replace the store, register it first with `nuxtApp.payload.vuefire = useSSRInitialState(replacement, firebaseApp, nuxtApp.vueApp)`, then delete `nuxtApp.payload.vuefire.f`.

To filter just one database, edit its cache in `state.databases`. To remove a key from every database, use this server plugin.

```js
export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.hook('app:rendered', () => {
    const state = nuxtApp.payload.vuefire
    const caches = state.databases ? Object.values(state.databases) : [state.f]
    for (const cache of caches) delete cache.profile
  })
})
```

With `databaseId` configured and the [Firestore emulator](./emulators.md) enabled, Nuxt connects `(default)` at startup. It connects each named database, including `archive`, the first time you select it through `useFirestore()`. If you use `getFirestore(app, 'archive')` first, call `connectFirestoreEmulator()` on that instance before any read or write. Connect other Firebase apps manually.
<!-- end -->

### Firestore payloads

**From `nuxt-vuefire` 1.3**, an app that only uses Auth can set `firestorePayload: false` under `vuefire` to keep Firestore payload handlers from pulling Firestore into the client bundle.

Leave the default (`true`) if your Nuxt payload can contain Firestore values such as `Timestamp`, `GeoPoint` or `Bytes`, even when only server code creates them. The option preserves non-enumerable document IDs in both modes. Other imports can still bring Firestore into your bundle.

## Auto-imports

In a Nuxt app with auto-imports enabled, use these functions directly inside component setup. Import Firebase SDK functions such as `collection`, `doc` and `signOut` from their Firebase packages.

| Service | Available functions |
| --- | --- |
| Firebase app | `useFirebaseApp()` |
| Firestore | `useFirestore()`, `useCollection()`, `useDocument()`, `useCollectionMap()` (unreleased, planned for Nuxt VueFire 1.4 and VueFire 3.5) |
| Realtime Database | `useDatabase()`, `useDatabaseList()`, `useDatabaseObject()` |
| Cloud Storage | `useFirebaseStorage()`, `useStorageFile()`, `useStorageFileUrl()`, `useStorageFileMetadata()` |
| Authentication, when enabled | `useFirebaseAuth()`, `useCurrentUser()`, `getCurrentUser()` |

<!-- next -->

On `main` (unreleased, planned for VueFire 3.5), `useStorageList()` is also available.

<!-- end -->

For explicit imports, use `#imports` for the Nuxt wrappers. The user helpers use the current Nuxt app to find the correct request during SSR.

```vue
<script setup>
import { useFirebaseApp } from '#imports'

const projectId = useFirebaseApp().options.projectId
</script>

<template>
  <p>Connected to {{ projectId }}</p>
</template>
```

## Add another Firebase service

Use the initialized app returned by `useFirebaseApp()`. For browser-only SDKs, create a [client plugin for Analytics](/guide/other-firebase-services.md#Nuxt). You do not need a second call to `initializeApp()` or `app.use(VueFire)`.
