---
description: Enable Firebase Authentication in Nuxt and use session cookies to identify signed-in users during server rendering.
---

# Authentication in Nuxt

Use `auth: true` to track sign-in. To identify users during SSR, configure [Admin SDK credentials](./getting-started.md#Configuring-the-Admin-SDK) or run the [emulators](./emulators.md).

In `nuxt-vuefire` 1.3, without either, the server renders anonymously and sign-in works in the browser.

If a direct request to a private page must also identify the user, [enable session cookies](#Session-Cookie). Keep the Firebase web configuration from [Getting Started](./getting-started.md#Configuration).

```ts
export default defineNuxtConfig({
  modules: ['nuxt-vuefire'],
  vuefire: {
    config: { /* your Firebase web app settings */ },
    auth: true,
  },
})
```

## Sign in and sign out

Enable Google as a provider in Firebase Authentication and add your app's domain to the authorized domains. Use the [Auth emulator](./emulators.md) to try the flow locally. The module auto-imports the user helpers. Import sign-in methods from `firebase/auth`.

```vue
<script setup>
import { GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth'

const auth = useFirebaseAuth()
const user = useCurrentUser()
const message = ref('')

async function toggleSession() {
  if (!auth) return
  message.value = ''
  try {
    if (user.value) {
      await signOut(auth)
    } else {
      await signInWithPopup(auth, new GoogleAuthProvider())
    }
  } catch {
    message.value = 'Could not update your session. Please try again.'
  }
}
</script>

<template>
  <p v-if="user">Signed in as {{ user.displayName || user.email || user.uid }}</p>
  <button @click="toggleSession">{{ user ? 'Sign out' : 'Sign in with Google' }}</button>
  <p v-if="message" role="alert">{{ message }}</p>
</template>
```

`useFirebaseAuth()` returns `null` on the server. Use `useCurrentUser()` for reactive profile data. During hydration, the initial profile contains fields such as `uid` and `displayName`. Wait for Firebase Auth in the browser before calling methods that need a full Firebase user.

## Protect a route

`getCurrentUser()` waits for the initial Auth state. Use the Nuxt auto-import in a component, plugin or route middleware so the server reads the current request. Outside those contexts, call it inside `nuxtApp.runWithContext()`.

For an SSR app, enable [session cookies](#Session-Cookie) before using this middleware. With browser-only authentication, use it on client-rendered routes. Create `app/middleware/auth.ts` (`middleware/auth.ts` in Nuxt 3).

```ts
export default defineNuxtRouteMiddleware(async () => {
  const user = await getCurrentUser()
  if (!user) return navigateTo('/login')
})
```

Apply the middleware to a private page, for example `app/pages/account.vue`. Leave the login page public to avoid a redirect loop.

```vue
<script setup>
definePageMeta({ middleware: ['auth'] })
const user = useCurrentUser()
</script>

<template>
  <p v-if="user">Account {{ user.uid }}</p>
</template>
```

Middleware controls navigation. Enforce access to data with [Firebase Security Rules](https://firebase.google.com/docs/rules) and verify authorization separately in server endpoints. To handle sign-out while a private page is already open, watch the user in the page's setup.

```ts
watch(user, (current, previous) => {
  if (previous && !current) return navigateTo('/login')
})
```

### Redirects on reload

If `<NuxtLink>` opens `/account` but reloading the page or visiting it directly redirects you to `/login`, check your `routeRules` in `nuxt.config.ts`. When Nuxt prerenders a page, the middleware runs at build time without a user session. The generated HTML can contain the redirect even if you enable session cookies.

Exclude each protected route from prerendering. By default, `nuxt generate` can follow a link to `/account` and prerender the page even without a `'**': { prerender: true }` rule.

- For **SSR**, use `'/account': { prerender: false }`. This requires a running Nuxt server with [the Admin SDK and session cookies](#Session-Cookie) configured.
- For **browser-only Auth**, use `'/account': { prerender: false, ssr: false }`. On a static host, rewrite requests for `/account` to Nuxt's generated SPA fallback (`200.html`). Use `index.html` only for a [fully client-rendered app](./deployment.md#Client-only-app).

## Customizing your Auth dependencies

```ts
export default defineNuxtConfig({
  vuefire: {
    // Keep your web app config here.
    auth: {
      enabled: true,
      persistence: ['browserSession'],
    },
  },
})
```

- `persistence` defaults to `['indexedDBLocal', 'browserLocal']`. Use `browserSession` for tab-scoped persistence or `inMemory` to avoid persistent browser storage.
- `popupRedirectResolver` defaults to `'browser'`. Set it to `false` only if you do not use popup or redirect sign-in.
- `errorMap` defaults to `'debug'` in development and `'prod'` in production. Set it to `false` to omit the explicit error map.

When Vitest loads the Node.js build of Firebase Auth, Nuxt VueFire skips the browser resolver automatically. You can keep the default configuration in tests. Run popup and redirect sign-in tests in a real browser.

See [Firebase Auth dependencies](https://firebase.google.com/docs/auth/web/custom-dependencies) for the underlying SDK options.

## Session Cookie

Enable SSR and [configure the Admin SDK](./getting-started.md#Configuring-the-Admin-SDK). The service account needs permission to read Auth users and create session cookies. When using remote signing, enable the IAM Service Account Credentials API and grant the appropriate signing permission as described in [Firebase's custom token guide](https://firebase.google.com/docs/auth/admin/create-custom-tokens#iam_api_not_enabled).

```ts
export default defineNuxtConfig({
  vuefire: {
    // Keep your web app config and Admin SDK settings here.
    auth: { enabled: true, sessionCookie: true },
  },
})
```

The module posts a fresh ID token to `/api/__session` and stores the resulting session in the `__session` cookie. On the next page request the server verifies the cookie before rendering. Sign out to clear it.

<!-- next -->
**Auth tenants on `main` (unreleased, planned for Nuxt VueFire 1.4 and VueFire 3.5).** Nuxt VueFire 1.3 checks cookies at the project level. If you use tenant sessions with VueFire 3.4, upgrade both packages together. Upgrading Core alone can leave signed-in users seeing a guest page during SSR.

Set one fixed `tenantId` per deployment in `nuxt.config.ts`. The browser and server use it for sign-in and session verification. Never take the tenant ID from a client request. Use a separate host for each tenant and keep `__session` scoped to that host.

Session cookies require the web app and the Admin SDK to use the same Firebase project at runtime. If `config.projectId` and `admin.options.projectId` differ after Nuxt applies environment overrides, the server refuses to mint a session and renders pages as a guest. If `admin.options.projectId` is unset, check the project supplied by `FIREBASE_CONFIG` too.

```ts
export default defineNuxtConfig({
  vuefire: {
    // Keep your web app config and Admin SDK settings here.
    auth: { tenantId: 'tenant-a', sessionCookie: true },
  },
})
```

Omit `sessionCookie` for browser-only sign-in. Without `tenantId`, the server accepts only project sessions. If Firebase restores a user outside the configured tenant, `useCurrentUser().value` is `null` even though the SDK keeps the user signed in. Check `auth.currentUser?.tenantId` before using the SDK user directly.

If you remove `tenantId` on the same host, `useCurrentUser()` in the browser can still return the previous tenant user while SSR renders a guest. Check the tenant in route middleware too.

Before you change or remove `tenantId` or sign out an anonymous user, [link a sign-in credential](https://firebase.google.com/docs/auth/web/anonymous-auth) in the original tenant with `await linkWithCredential(user, credential)`. Only sign out once linking succeeds. To sign back in, use a deployment configured with the original `tenantId`. If you already changed or removed it, restore the original value before linking or signing back in. Linking does not move data to another tenant.

After a redirect, Firebase can sign the user in before the session cookie is written. If that write fails or times out, Nuxt stops startup. The browser may still be signed in while SSR sees a guest or a previous session. Check the session endpoint, then reload to retry.

If a redirect fails and Firebase restores a guest, Nuxt clears the session used for SSR only if the cookie still matches. Keep the session endpoint within the cookie path when possible. Otherwise, let Nuxt handle the internal `POST` under the rendered page’s path so it can compare and clear the cookie in one request.

Deploy the new session endpoint before the new client. A previous server can ignore `X-VueFire-Verify-Only: 1` and set `__session` before Firebase accepts the redirect sign-in. SSR can then show a signed-in user even if the browser rejects the sign-in. To roll back, restore the previous client first. Keep the new endpoint available until all tabs running the newer client have reloaded or closed.

With session cookies enabled, run `await signOut(auth)` before replacing a restored user from another tenant or switching between tenant and project accounts. Once Firebase restores the user in `auth.currentUser`, VueFire blocks a direct replacement with `auth/login-blocked`. Sign out before calling `signInWithRedirect` because Firebase can process the redirect before restoring that user. Firebase can return an existing anonymous user without attempting a new sign-in.

On `main` (unreleased), if a reverse proxy reserves `/api`, set `auth: { sessionCookie: { endpoint: '/mint' } }`. Start the path with `/`. Nuxt resolves it relative to `app.baseURL`. Use only ASCII letters, digits, underscores and hyphens in each segment. Route the resulting path to Nuxt on the same origin. The cookie name and path stay the same.

When deploying or rolling back a path change, route `POST` requests on both the old and new paths to the session handler until all open tabs have reloaded. Older clients can mistake a fallback HTML page with status `200` for a successful sign-out, leaving the session cookie in place.
<!-- end -->

Wait for each sign-in or sign-out to finish before starting another.

**From `nuxt-vuefire` 1.3.0**, Firebase rejects a sign-in with `auth/login-blocked` if a newer sign-in or sign-out supersedes it while the module is preparing its cookie request. The module cannot cancel a sign-in while Firebase is still checking credentials. Handle the rejection before redirecting.

By default the cookie uses `secure: true`, `httpOnly: true`, `sameSite: 'lax'` and `path: '/'`. The Firebase session lasts five days. Passing an options object with `maxAge` in seconds changes the browser cookie's lifetime only. A longer cookie cannot extend the Firebase session.

**Revocation checks are on by default.** Verification adds a user lookup for valid cookies. A revoked session, a disabled or deleted user, or failed verification results in a signed-out render. Setting `sessionCookie: { checkRevoked: false }` skips that lookup and may leave revoked sessions usable until expiry. New sessions always check revocation. `decodeSessionCookie()` from `vuefire/server` uses the same default. See [Firebase session management](https://firebase.google.com/docs/auth/admin/manage-cookies).

## Check the session endpoint

Sign in, reload a protected page, then sign out. Inspect the status of `POST /api/__session` in the browser network panel. Avoid logging tokens or cookies.

<!-- next -->
With the custom endpoint on `main`, inspect `POST /mint` instead, or `POST /store/mint` if `app.baseURL` is `/store/`.

The client on `main` accepts only `201` when setting the cookie and `204` when clearing it. If sign-in or sign-out is blocked, reload the app and try again.
<!-- end -->

| HTTP status | What it means |
| --- | --- |
| 201 | The server set a session cookie. |
| 204 | The server cleared the cookie on sign-out. |
| 401 | The ID token was invalid or issued more than five minutes ago. Sign in again to get a fresh token. |
| 403 | Check the JSON content type and same-origin request headers. |
| 404 | Verify SSR, Auth, `sessionCookie` and Admin credentials or emulator discovery were enabled when Nuxt built the app. |
| 500 | Verify the Admin SDK configuration and permissions. Unexpected verification failures preserve the existing cookie. |

Behind a reverse proxy, forward the original host and protocol in `X-Forwarded-Host` and `X-Forwarded-Proto`. The module uses them when comparing origins if the browser omits `Sec-Fetch-Site`.
