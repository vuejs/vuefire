---
description: Upgrade to nuxt-vuefire 1.2 with VueFire 3.3 and check Node.js requirements, module configuration and server rendering.
---

# Upgrade to Nuxt VueFire 1.2

<!-- next -->
To test [Nuxt VueFire 1.3 (unreleased)](./getting-started.md#Installation), follow the installation steps instead of the stable command below.
<!-- end -->

Check your Nuxt version directly. `nuxt-vuefire@1.2.0` declared Nuxt 3.1.0 as its minimum.

<!-- next -->
**Nuxt VueFire 1.3 (unreleased)** checks for Nuxt 3.6.2 or newer.
<!-- end -->

If Nuxt is below the minimum declared by the installed module, it disables VueFire and logs "Module `vuefire` is disabled". An explicit import such as `import { useCurrentUser } from '#imports'` can then fail the build.

Check your app in development and production. If you use Firestore, reload a server-rendered page and verify that timestamps still have their methods after [hydration](./ssr.md#What-runs-where).

Upgrade `nuxt-vuefire` and `vuefire` together. The 1.2 module requires Node.js 22 or newer and a stable VueFire release starting at 3.3.0. Check the [installation requirements](./getting-started.md#Installation) for your local, CI and deployment runtimes.

When upgrading from 1.1.x to 1.2.0, install the following versions. If you already use 1.2.0, skip this command.

```sh
npm install nuxt-vuefire@1.2.0 vuefire@3.3.0
```

These releases add support for Firebase 13 and Firebase Admin 14. You can keep an existing SDK version if it meets the [peer dependency ranges](./getting-started.md#Installation).

## Check code that runs on the server

- Call `useCurrentUser()` and `getCurrentUser()` in the current Nuxt context. Move module-level calls into setup, middleware or plugins.
- Use the hydrated profile for display. Code that reads an ID token or calls Firebase user methods must wait for the browser's Auth instance. The SSR user payload no longer contains tokens or the API key.
- If you handle SSR manually outside Nuxt, review the [VueFire 3.3 migration notes](https://github.com/vuejs/vuefire/blob/v3.3.0/CHANGELOG.md). The Nuxt module already supplies the Vue app for request isolation.

## Check sessions and deployment

1. Confirm the server can read Firebase Auth users. [Session revocation checks](./auth.md#Session-Cookie) are enabled by default.
2. Update code that interprets responses from `/api/__session`. Stale tokens now return `401` and cookie creation failures return `500`. Browser requests must send same-origin JSON. Behind a reverse proxy, forward `X-Forwarded-Host` and `X-Forwarded-Proto` so the [origin check](./auth.md#Check-the-session-endpoint) sees the public host.
3. Reload an authenticated page and check for `Cache-Control: private, no-store`. Sign out and reload again to confirm that private data is gone.
4. In private production-mode tests, replace `VUEFIRE_EMULATORS=1` with `VUEFIRE_EMULATORS=true`. Remove the flag for deployment. Production builds ignore App Check debug settings.

For the complete release history, see the [Nuxt VueFire changelog](https://github.com/vuejs/vuefire/blob/nuxt-vuefire%401.2.0/packages/nuxt/CHANGELOG.md).
