---
description: Upgrade from VueFire 3.3 to 3.4 and check request state, named Firebase apps and permission errors in existing bindings.
---

# Upgrade to VueFire 3.4 %{#Upgrade-to-VueFire-3-3}%

Install VueFire 3.4 in your Vue app. If you already use a supported Firebase SDK, you can keep it.

```sh
npm install vuefire@3.4.0
```

For Nuxt, [upgrade both packages together](/nuxt/upgrading.md). Coming from VueFire 2? Start with the [migration guide](/cookbook/migration-v2-v3.md).

- If you use the [Options API](./getting-started.md#Options-API) on Vue 2.7 or 3.2, upgrade to VueFire 3.4 for database bindings.
- On the client, after Firestore denies access, [rebinding the same document or query](./realtime-data.md#Subscription-state) in the same Firestore instance requires server confirmation. Test your loading and error states offline.
- In VueFire 3.4, Realtime Database lists bound through the Options API reset to `[]` instead of `null` when access is denied.
- If you use Vite and serialize Firestore data with `devalue`, you can add [`VueFireVite()`](./ssr.md#Smaller-Firestore-client-bundles) to remove unused Firestore exports from production client builds.
- To delete an uploaded file, use [`deleteObject()`](./storage.md#Deleting-a-file) on its binding.

If you upgrade from VueFire 3.2, also check the changes below.

## Check server rendering

Component setup and `app.runWithContext()` already provide a Vue app. Outside that context, pass the current request's Vue app explicitly. This matters when more than one Vue app shares a Firebase app.

```ts
import { usePendingPromises, useSSRInitialState } from 'vuefire'

// Before rendering the request
const state = useSSRInitialState(undefined, firebaseApp, app)

// After registering any bindings outside components
await usePendingPromises(firebaseApp, app)
```

For server-side Auth helpers outside a Vue context, use `useCurrentUser(undefined, app)` or `await getCurrentUser(undefined, app)`. See [request isolation](./ssr.md#Request-isolation-in-VueFire-3-3).

On Vue 2.7 with SSR or named Firebase apps, call `VueFire(app, { firebaseApp })` on each root app. See [Vue 2 setup](./getting-started.md#Vue-2).

## Check changes in your components

- **Read access** — Denied reads clear Firestore collections and `useDatabaseList()` to `[]`. Documents, objects, Storage URLs and metadata become `null`. [Handle read failures](/cookbook/loading-state.md) before displaying an empty state.
- **Named Firebase apps** — Passing a name to `useFirebaseApp`, `useFirestore`, `useDatabase` or `useFirebaseStorage` selects that exact app, including in components. A missing name throws. Omit the argument for the installed app.
- **Firestore converters** — VueFire preserves nested class instances and does not traverse references inside them. Return plain objects for fields that contain references you want VueFire to follow.
- **App Check** — Production builds ignore the debug option. Verify the deployed provider before enforcing App Check.

## Check server credentials

These changes affect `vuefire/server`, which runs on your server.

- **Session revocation** — `decodeSessionCookie()` checks revocation by default. This needs permission to read Firebase Auth users and adds a request for each valid session. Pass `false` as the third argument to skip the check; revoked sessions then stay valid until they expire.
- **Credential order** — `ensureAdminApp()` checks `GOOGLE_APPLICATION_CREDENTIALS` first, including file paths. Only when it is unset does `FIREBASE_PRIVATE_KEY` take precedence over the Firebase platform account. Unset both to use platform credentials.
- **Error messages** — Errors thrown while initializing the Admin SDK or creating an App Check token no longer include the original SDK message and code. Check your server logs and configuration instead of matching on those messages.

See the [3.4.0 release notes](https://github.com/vuejs/vuefire/blob/v3.4.0/CHANGELOG.md) for the complete changes.
