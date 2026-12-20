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

### Firestore payloads

<!-- stable -->
With `nuxt-vuefire` 1.2, keep the configuration above. The module always includes Firestore payload handlers.
<!-- end -->

<!-- next -->
**From `nuxt-vuefire` 1.3 (unreleased)**, an app that only uses Auth can set `firestorePayload: false` under `vuefire` to keep these handlers from pulling Firestore into the client bundle.

Leave the default (`true`) if your Nuxt payload can contain Firestore values such as `Timestamp`, `GeoPoint` or `Bytes`, even when only server code creates them. The option preserves non-enumerable document IDs in both modes. Other imports can still bring Firestore into your bundle.
<!-- end -->

## Auto-imports

In a Nuxt app with auto-imports enabled, use these functions directly inside component setup. Import Firebase SDK functions such as `collection`, `doc` and `signOut` from their Firebase packages.

| Service | Available functions |
| --- | --- |
| Firebase app | `useFirebaseApp()` |
| Firestore | `useFirestore()`, `useCollection()`, `useDocument()` |
| Realtime Database | `useDatabase()`, `useDatabaseList()`, `useDatabaseObject()` |
| Cloud Storage | `useFirebaseStorage()`, `useStorageFile()`, `useStorageFileUrl()`, `useStorageFileMetadata()` |
| Authentication, when enabled | `useFirebaseAuth()`, `useCurrentUser()`, `getCurrentUser()` |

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
