---
description: Configure Firebase App Check for a Vue app with VueFire and test verified requests during local development.
---

# Firebase App Check

[App Check](https://firebase.google.com/docs/app-check) helps Firebase verify requests from your app. Use Authentication to identify users and Security Rules to authorize their actions. In Nuxt, [configure the module](/nuxt/app-check.md).

## Installation

Register your web app in Firebase App Check and choose [reCAPTCHA Enterprise](https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider) or [reCAPTCHA v3](https://firebase.google.com/docs/app-check/web/recaptcha-provider). Supply the **public site key** for the selected provider. In a Vue 3 app built with Vite, register the client module before mounting.

```js
import { createApp } from 'vue'
import { ReCaptchaEnterpriseProvider } from 'firebase/app-check'
import { VueFire, VueFireAppCheck } from 'vuefire'
import { firebaseApp } from './firebase'
import App from './App.vue'

const app = createApp(App)
app.use(VueFire, {
  firebaseApp,
  modules: [
    VueFireAppCheck({
      provider: new ReCaptchaEnterpriseProvider('your-public-site-key'),
      isTokenAutoRefreshEnabled: true,
      debug: import.meta.env.DEV,
    }),
  ],
})
app.mount('#app')
```

For v3, import `ReCaptchaV3Provider` and use it with your v3 site key. In SSR applications, keep browser-specific providers in the client entry point.

For protected SSR reads, install `firebase-admin` and configure server credentials that can mint App Check tokens. In the server entry only, after installing VueFire and before reading data, pass the request’s Vue app and its Firebase web app (configured with `appId`).

<!-- stable -->
With **VueFire 3.1.9 through 3.3.0**, install `consola` separately when using `vuefire/server`.
<!-- end -->

<!-- next -->
Starting with **VueFire 3.4** (not yet released), VueFire installs `consola` automatically.
<!-- end -->

```js
import { ensureAdminApp, VueFireAppCheckServer } from 'vuefire/server'

VueFireAppCheckServer(app, ensureAdminApp(), firebaseApp)
```

## Verify local and deployed requests

In local development, register the generated debug token in **Firebase Console → App Check → Apps → Manage debug tokens**. Reload the page and try a read. Keep debug tokens private. See the [Firebase debug provider guide](https://firebase.google.com/docs/app-check/web/debug-provider).

VueFire ignores debug settings in production. Check App Check metrics for your deployed domain before enforcing protection. If requests fail, verify the provider, site key, registered domain and Firebase app ID.
