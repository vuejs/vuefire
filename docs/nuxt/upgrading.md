---
description: Upgrade to nuxt-vuefire 1.3 with VueFire 3.4 and check Node.js requirements, module configuration and server rendering.
---

# Upgrade to Nuxt VueFire 1.3 %{#Upgrade-to-Nuxt-VueFire-1-2}%

**Nuxt VueFire 1.3** checks for Nuxt 3.6.2 or newer. Upgrade `nuxt-vuefire` and `vuefire` together. The 1.3 module requires Node.js 22 or newer and a stable VueFire release starting at 3.4.0. Check the [installation requirements](./getting-started.md#Installation) for your local, CI and deployment runtimes.

```sh
npm install nuxt-vuefire@1.3.0 vuefire@3.4.0
```

You can keep an existing SDK version if it meets the [peer dependency ranges](./getting-started.md#Installation).

If Nuxt is below the minimum declared by the installed module, it disables VueFire and logs "Module `vuefire` is disabled". An explicit import such as `import { useCurrentUser } from '#imports'` can then fail the build.

Check your app in development and production. If you use Firestore, reload a server-rendered page and verify that timestamps still have their methods after [hydration](./ssr.md#What-runs-where).

- If you use [session cookies](./auth.md#Session-Cookie), handle `auth/login-blocked` before redirecting. A newer sign-in or sign-out can interrupt a sign-in during cookie preparation.
- Keep [Firestore payload handlers](./configuration.md#Firestore-payloads) enabled if your payload can contain Firestore values. In an Auth-only app, you can set `firestorePayload: false`.

## Check code that runs on the server

- Call `useCurrentUser()` and `getCurrentUser()` in the current Nuxt context. Move module-level calls into setup, middleware or plugins.
- Use the hydrated profile for display. Code that reads an ID token or calls Firebase user methods must wait for the browser's Auth instance. The SSR user payload no longer contains tokens or the API key.
- If you handle SSR manually outside Nuxt, review the [VueFire 3.3 migration notes](https://github.com/vuejs/vuefire/blob/v3.3.0/CHANGELOG.md). The Nuxt module already supplies the Vue app for request isolation.

## Check sessions and deployment

1. Confirm the server can read Firebase Auth users. [Session revocation checks](./auth.md#Session-Cookie) are enabled by default.
2. If you handle `/api/__session` responses yourself, update your checks when upgrading from 1.1. Since Nuxt VueFire 1.2, ID tokens older than five minutes return `401` (previously `301`) and cookie creation failures return `500` (previously `401`). Browser requests must send same-origin JSON. Behind a reverse proxy, forward `X-Forwarded-Host` and `X-Forwarded-Proto` so the [origin check](./auth.md#Check-the-session-endpoint) sees the public host.
3. Reload an authenticated page and check for `Cache-Control: private, no-store`. Sign out and reload again to confirm that private data is gone.
4. In private production-mode tests, replace `VUEFIRE_EMULATORS=1` with `VUEFIRE_EMULATORS=true`. Remove the flag for deployment. Production builds ignore App Check debug settings.

For the complete release history, see the [Nuxt VueFire changelog](https://github.com/vuejs/vuefire/blob/nuxt-vuefire%401.3.0/packages/nuxt/CHANGELOG.md).
