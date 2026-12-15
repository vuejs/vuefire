---
description: Separate public Firebase web settings from server credentials and configure environment variables for Nuxt VueFire.
---

# Environment variables

Nuxt VueFire uses public settings to initialize the Firebase web app and separate server settings for the Admin SDK. Set deployment variables on the host. Nuxt does not read a local `.env` file when you start a built server.

## Public web app settings

Declare the fields that Nuxt should override. Empty strings below are placeholders. Supply the matching values before starting the app.

```ts
export default defineNuxtConfig({
  modules: ['nuxt-vuefire'],
  vuefire: {
    config: {
      apiKey: '',
      authDomain: '',
      projectId: '',
      appId: '',
    },
  },
})
```

```dotenv
NUXT_PUBLIC_VUEFIRE_CONFIG_API_KEY=your-web-api-key
NUXT_PUBLIC_VUEFIRE_CONFIG_AUTH_DOMAIN=your-project.firebaseapp.com
NUXT_PUBLIC_VUEFIRE_CONFIG_PROJECT_ID=your-project
NUXT_PUBLIC_VUEFIRE_CONFIG_APP_ID=your-web-app-id
```

Nuxt exposes these values through `useRuntimeConfig().public.vuefire.config`. For a generated static site, supply them at build time and regenerate the site after changes. See [Nuxt runtime config](https://nuxt.com/docs/4.x/guide/going-further/runtime-config).

## Admin SDK

For [SSR sessions](./auth.md#Session-Cookie) or [server App Check](./app-check.md#Server-rendering), the module decides which plugins to include during setup. Provide a credential path at build time and make the credential available on the running server, or configure the runtime role on App Hosting. Merely adding a variable after a build cannot add a missing plugin.

- **Local development** — Prefer the [emulators](./emulators.md). If you need a service account, point `GOOGLE_APPLICATION_CREDENTIALS` to a private file outside your repository. The module resolves relative paths from the Nuxt project root.
- **Firebase App Hosting** — Set `vuefire.useRole: true` and leave `GOOGLE_APPLICATION_CREDENTIALS` unset to use Application Default Credentials. The runtime account still needs permission for the operations you enable.
- **Other hosts** — Use a mounted credential file or supply one-line service account JSON as `GOOGLE_APPLICATION_CREDENTIALS` through your host's secret manager. Inline JSON takes precedence over platform credentials.

```dotenv
GOOGLE_APPLICATION_CREDENTIALS=/path/to/private/service-account.json
```

Never put service account data in `NUXT_PUBLIC_*`, `vuefire.config` or client code. Keep local `.env` and credential files out of version control.

## AppCheck

In development, `FIREBASE_APPCHECK_DEBUG_TOKEN` supplies a [registered debug token](./app-check.md#Debug-Tokens) if `appCheck.debug` is unset or `true`. Use it only in a private environment. Explicit `debug: false` disables this override. Production builds disable debugging.

## Debugging utilities

[Emulator discovery](./emulators.md) runs by default in development. In a production-mode test, set `VUEFIRE_EMULATORS=true` before the build. No other value enables discovery and `vuefire.emulators: false` always wins.

For services reported by the Hub, the following variables can override the discovered addresses. Use the format `host:port` without a URL scheme.

| Service | Variable |
| --- | --- |
| Firestore | `FIRESTORE_EMULATOR_HOST` |
| Realtime Database | `FIREBASE_DATABASE_EMULATOR_HOST` |
| Authentication | `FIREBASE_AUTH_EMULATOR_HOST` |
| Storage | `FIREBASE_STORAGE_EMULATOR_HOST` |
| Functions | `FIREBASE_FUNCTIONS_EMULATOR_HOST` |

Remove test overrides before building and deploying a live app.
