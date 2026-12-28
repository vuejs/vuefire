---
description: Register VueFireAuth, sign users in and out, read the current Firebase user and protect Vue Router routes.
---

# Firebase Authentication

Use `VueFireAuth()` to track the signed-in user and Firebase Auth methods to change the session. For Nuxt, [enable Auth in the module](/nuxt/auth.md) and use the request-aware helpers.

## Installation

Enable a sign-in provider in Firebase Authentication. In a Vue 3 app, add the Auth module when you [register VueFire](./getting-started.md#Setup).

```js
// src/main.js
import { createApp } from 'vue'
import { VueFire, VueFireAuth } from 'vuefire'
import { firebaseApp } from './firebase'
import App from './App.vue'

const app = createApp(App)
app.use(VueFire, { firebaseApp, modules: [VueFireAuth()] })
app.mount('#app')
```

## Auth instance

Use `useFirebaseAuth()` inside setup to access Auth. It returns `null` on the server. Run browser sign-in methods from a user action.

### Providers

For [Google sign-in](https://firebase.google.com/docs/auth/web/google-signin), enable the Google provider and authorize your site's domain. This component uses a popup.

```vue
<script setup>
import { ref } from 'vue'
import { GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth'
import { useCurrentUser, useFirebaseAuth } from 'vuefire'

const auth = useFirebaseAuth()
const user = useCurrentUser()
const message = ref('')

async function toggleSession() {
  if (!auth) return
  message.value = ''
  try {
    if (user.value) await signOut(auth)
    else await signInWithPopup(auth, new GoogleAuthProvider())
  } catch {
    message.value = 'Could not update your session. Please try again.'
  }
}
</script>

<template>
  <p v-if="user === undefined">Checking sign-in…</p>
  <template v-else>
    <p v-if="user">Hello {{ user.displayName || user.email || user.uid }}</p>
    <button @click="toggleSession">{{ user ? 'Sign out' : 'Sign in with Google' }}</button>
  </template>
  <p v-if="message" role="alert">{{ message }}</p>
</template>
```

For redirects, import `signInWithRedirect` and `getRedirectResult` from `firebase/auth`. Start the redirect in the click handler and read its result after the browser returns. See [Firebase redirect guidance](https://firebase.google.com/docs/auth/web/redirect-best-practices).

## Current User

`useCurrentUser()` returns a ref. Use `user.value` in JavaScript and `user` directly in templates.

| Value | What to display |
| --- | --- |
| `undefined` | Firebase is still resolving the initial session. |
| `null` | No user is available for this app. Offer sign-in. |
| A user object | Use `uid` for the identity and `displayName` or `email` for a label. |

Use the [current user as a reactive source](./realtime-data.md#Switch-subscriptions) to start and stop listeners when the account changes.

<!-- next -->
On `main` (unreleased, planned for VueFire 3.5), `VueFireAuth()` also discards the data kept by VueFire when the user signs out or switches accounts, so new components no longer start with it. Firestore’s own cache is not cleared. A new listener can still receive the previous account’s documents from it before the server responds.

With custom SSR, if the server rendered for a signed-in user, pass that user to `VueFireAuth(initialUser)` on the client. For a fixed tenant, use `VueFireAuth({ tenantId, initialUser })`. VueFire discards that user's cached data if the configured tenant excludes the user or the browser session doesn't match. Restore the original render’s store with `useSSRInitialState()` before supplying a replacement, because VueFire may discard the first payload if the session doesn’t match. Send a plain object with its `uid`, its `tenantId` and any fields the page shows, such as `displayName`, because the result of `createServerUser()` can’t be serialized. Nuxt does this for you.

To remount components that show account-specific data when the account changes, use `:key="JSON.stringify(user ? [user.tenantId ?? null, user.uid] : null)"`. The key also changes when two tenants use the same UID.
<!-- end -->

### Wait for the user to be loaded

In the browser, keep `VueFireAuth()` to track sign-in. Passing `app` to a guard does not transfer the browser session to the server. For SSR, create a Vue app and router per request. In the server entry, install VueFire **without** `VueFireAuth()` so its listener cannot overwrite the verified user. Install `firebase-admin`, configure Admin credentials and use a [Firebase session cookie](https://firebase.google.com/docs/auth/admin/manage-cookies) named `__session`.

Starting with **VueFire 3.4**, VueFire installs `consola` automatically.

With **VueFire 3.1.9 through 3.3.0**, install `consola` separately when using `vuefire/server`.

For this custom example, serve the app, SSR routes and `/api/session` directly from the same HTTPS server so it receives both `__session` and the browser ID cookie. [Firebase Hosting rewrites](https://firebase.google.com/docs/hosting/manage-cache#using_cookies) to Cloud Functions or Cloud Run forward only `__session`, so this two-cookie setup cannot be used there.

All tabs share `__session`. Keep the same account across tabs with local Auth persistence. Do not use `browserSessionPersistence` with this SSR flow.

The popup example above handles browser-only sign-in. For SSR, replace its sign-in and sign-out calls with the functions below and pass a CSRF token from your server. Keep the browser signed in after the cookie exchange so `VueFireAuth()` and the client guard can still see the user. Await both steps before navigating. If either fails, report the error and allow a retry. If cookie creation fails after the popup succeeds, offer a separate retry button that calls `signInWithSession` again with the current user. The toggle would sign that user out.

If `__session` expires while the browser is still signed in, use the same retry to request a new cookie without opening another popup. On explicit sign-out, have the server record the logout time and require a verified `auth_time` after it before issuing another cookie. Another tab may still have a cached user.

If the server requires a more recent sign-in, offer a button that calls `signInWithSession(auth, csrfToken, true)`. Refreshing an ID token alone does not change `auth_time`. Firebase records whole seconds. If sign-in and sign-out share a timestamp, keep the strict check and retry reauthentication in the next second.

Use the same exclusive Web Lock in every tab until the cookie response and browser Auth update both finish. A second action fails immediately so you can offer a retry. This example requires the Web Locks API and `AbortSignal.timeout()` in a secure context. If the request times out, get a fresh CSRF token before retrying because the server may already have committed the change.

```js
// client/session.js
import { GoogleAuthProvider, reauthenticateWithPopup, signInWithPopup, signOut } from 'firebase/auth'

async function updateCookie(idToken, csrfToken) {
  const response = await fetch('/api/session', {
    method: 'POST',
    signal: AbortSignal.timeout(10_000),
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
    body: JSON.stringify({ idToken }),
  })
  if (!response.ok) throw new Error('Could not update the server session')
}

function withSessionLock(action) {
  return navigator.locks.request('vuefire-session', { ifAvailable: true }, (lock) => {
    if (!lock) throw new Error('A session change is in progress')
    return action()
  })
}

export async function signInWithSession(auth, csrfToken, reauthenticate = false) {
  return withSessionLock(async () => {
    const provider = new GoogleAuthProvider()
    let user = auth.currentUser
    if (!user || user.tenantId !== auth.tenantId) {
      user = (await signInWithPopup(auth, provider)).user
    } else if (reauthenticate) {
      await reauthenticateWithPopup(user, provider)
    }
    await updateCookie(await user.getIdToken(reauthenticate), csrfToken)
  })
}

export async function signOutWithSession(auth, csrfToken) {
  return withSessionLock(async () => {
    await updateCookie(null, csrfToken)
    await signOut(auth)
  })
}
```

Implement `POST /api/session` in your app. Validate the request origin and CSRF token. For a recent, verified ID token, create a session cookie using the Admin SDK and set `__session` with `HttpOnly`, `Secure`, `SameSite=Lax` and `Path=/`. For `idToken: null`, expire the same cookie with `Max-Age=0`, matching the original path and domain. Return success only after setting or clearing the cookie.

Disable both actions while a request is pending. To prevent a late response from restoring a session, keep a separate opaque `HttpOnly` browser ID across sign-outs. Bind the CSRF token to that ID and a server-side version. At commit, atomically check the version, advance it and store the new `__session` digest under that ID and version (clear the digest on sign-out). Reject stale requests and obtain a fresh CSRF token for the next action. Before `installServerAuth`, middleware must ignore cookies whose digest does not match the browser’s current record.

In the server entry, read the verified user for each request.

```js
// server/auth.js
import { getAuth } from 'firebase-admin/auth'
import { VueFire } from 'vuefire'
import {
  AUTH_COOKIE_NAME,
  createServerUser,
  decodeSessionCookie,
  ensureAdminApp,
  VueFireAuthServer,
} from 'vuefire/server'

export async function installServerAuth(app, firebaseApp, cookies) {
  app.use(VueFire, { firebaseApp })
  const admin = ensureAdminApp()
  const claims = await decodeSessionCookie(cookies[AUTH_COOKIE_NAME], admin)
  const user = claims ? createServerUser(await getAuth(admin).getUser(claims.uid)) : null
  VueFireAuthServer(firebaseApp, app, user)
}
```

In your async server entry, call `await installServerAuth(app, firebaseApp, cookies)` with the parsed request cookies before registering the guard or starting navigation. An absent or invalid cookie sets the user to `null`. This sets the VueFire user for the guard only. It does not sign the Firebase web SDK in on the server.

`getCurrentUser()` waits until the initial state resolves. Register a Vue Router guard after installing VueFire and before `app.use(router)` so it covers the first navigation. The example assumes a configured router and a public `/login` page. Pass the Vue app created for this request so the guard can find its Firebase app even outside an injection context.

```js
import { getCurrentUser } from 'vuefire'

router.beforeEach(async (to) => {
  if (!to.meta.requiresAuth) return
  const user = await getCurrentUser(undefined, app)
  if (!user) return '/login'
})
```

A guard runs on navigation. To react to logout on an already open page, watch `useCurrentUser()` from that page or a layout. Enforce data permissions in [Firebase Security Rules](https://firebase.google.com/docs/rules).

## Customize Auth dependencies

`VueFireAuth()` skips the browser popup and redirect resolver when tests load the Node.js build of Firebase Auth. If you pass your own dependencies, omit the resolver in that environment.

Replace `VueFireAuth()` in the modules array with `VueFireAuthWithDependencies()` if you need control over persistence or the popup resolver. For example, to keep a browser session in one tab, import these dependencies and use `authModule` in the array.

Use this example only for client-side Auth. Separate tab accounts can cause SSR to render another user’s data from the shared cookie.

```js
import { VueFireAuthWithDependencies } from 'vuefire'
import { browserPopupRedirectResolver, browserSessionPersistence } from 'firebase/auth'

const authModule = VueFireAuthWithDependencies({
  dependencies: {
    persistence: [browserSessionPersistence],
    popupRedirectResolver: browserPopupRedirectResolver,
  },
})
```

See [Firebase Auth dependencies](https://firebase.google.com/docs/auth/web/custom-dependencies) for other environments.

## Choose an Auth tenant

With VueFire 3.4, set `auth.tenantId = 'tenant-a'` in the browser before signing in, including after each reload. Changing `tenantId` leaves `auth.currentUser` signed in. To keep saved sessions separate, use a [different named Firebase app](https://docs.cloud.google.com/identity-platform/docs/multi-tenancy-authentication) for each tenant and keep one tenant per Auth instance.

For SSR, read `tenantId` from your server configuration. Use `const tenantAuth = getAuth(admin).tenantManager().authForTenant(tenantId)` to verify ID tokens, create and verify session cookies and call `getUser(uid)`. Never fall back to a project account with the same UID. Keep each tenant’s `__session` cookie separate, for example by using a different host per tenant.

In VueFire 3.4, replace both the `claims` and `user` declarations in `installServerAuth()`. Verify the cookie with `tenantAuth.verifySessionCookie(cookie, true)` and load the user with `tenantAuth.getUser(claims.uid)`. If the cookie is missing or verification fails, set `user` to `null` and skip the lookup.

<!-- next -->
On `main` (unreleased, planned for VueFire 3.5), set the tenant when registering VueFire in the browser.

```js
app.use(VueFire, {
  firebaseApp,
  modules: [VueFireAuth({ tenantId: 'tenant-a' })],
})
```

`VueFireAuth(initialUser)` still works. With `VueFireAuthWithDependencies()`, pass `tenantId` alongside `dependencies`. If an initial or restored user belongs to a different tenant or has no tenant, `useCurrentUser().value` returns `null`. VueFire leaves the SDK session intact, so check `auth.currentUser?.tenantId` before using an existing SDK user.

On `main`, `decodeSessionCookie()` rejects tenant cookies unless you pass the expected tenant ID. In `installServerAuth()` above, replace the `claims` and `user` declarations with these lines.

```js
const tenantId = 'tenant-a'
const tenantAuth = getAuth(admin).tenantManager().authForTenant(tenantId)
const claims = await decodeSessionCookie(cookies[AUTH_COOKIE_NAME], admin, true, tenantId)
const user = claims ? createServerUser(await tenantAuth.getUser(claims.uid)) : null
```
<!-- end -->
