---
description: Set up Firebase App Check in Nuxt VueFire, choose a reCAPTCHA provider and test the integration locally.
---

# App Check in Nuxt

[Firebase App Check](https://firebase.google.com/docs/app-check) helps Firebase services identify requests from your app. Use it alongside Authentication and Security Rules. A valid App Check token does not identify the signed-in user.

## Configure the provider

Register your web app in the Firebase console and configure [reCAPTCHA Enterprise](https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider) or [reCAPTCHA v3](https://firebase.google.com/docs/app-check/web/recaptcha-provider). Copy the public site key for that provider into your existing Nuxt configuration.

```ts
export default defineNuxtConfig({
  vuefire: {
    // Keep your Firebase web app config, including appId.
    appCheck: {
      provider: 'ReCaptchaEnterprise',
      key: 'your-public-site-key',
      isTokenAutoRefreshEnabled: true,
    },
  },
})
```

For reCAPTCHA v3, use `provider: 'ReCaptchaV3'` and its matching site key. The module initializes App Check for you. Keep secret keys out of `vuefire.appCheck` because Nuxt exposes these settings to the browser.

## Server rendering

The server plugin needs the [Admin SDK](./environment-variables.md#Admin-SDK) and `vuefire.config.appId`. Verify that the account can sign tokens. Check requests from both the first server render and subsequent browser navigation before enabling enforcement in Firebase.

## Debug Tokens

For local development, set `debug: true` inside `appCheck`. Open the browser console and register the generated token in Firebase under **App Check → Apps → Manage debug tokens**. Reload your app and retry the read.

You can also supply [`FIREBASE_APPCHECK_DEBUG_TOKEN`](./environment-variables.md#AppCheck) in a private development environment. Debug credentials reach the development browser. Keep tokens and debug builds private, and revoke any exposed tokens. See the [Firebase debug provider guide](https://firebase.google.com/docs/app-check/web/debug-provider).

Production builds disable debugging even if a token or `VUEFIRE_APPCHECK_DEBUG` is set. With emulators and no explicit Admin credentials, the module disables App Check. A successful emulator read alone cannot verify enforcement.

For a Vue app without Nuxt, follow the [Vue plugin setup](/guide/app-check.md).
