---
description: Choose static hosting or a server for your Nuxt app and configure Firebase access for the deployment environment.
---

# Deploy a Nuxt app

Choose a deployment based on when each page needs Firebase data. Static hosting works for public pages and browser-side Firebase access. Personalized server rendering and `/api/__session` require a running Nuxt server.

| What you need | Where to start |
| --- | --- |
| Public pages generated at build time | [Static hosting](#Static-hosting) |
| A single-page app that reads Firebase in the browser | [Client-only deployment](#Client-only-app) |
| A different initial response per visitor | [Server deployment](#Server-deployment) |
| Public and private pages in one app | [Route rules](#Route-Rules) |

<a id="Spark-plan"></a>

## Static hosting

Generate the app and point your hosting provider at `.output/public`.

```sh
npx nuxt generate
```

Prerendered pages contain the data available during the build. Limit them to public content. VueFire can listen for later changes once the browser hydrates the page.

For [Firebase Hosting](https://firebase.google.com/docs/hosting/quickstart), configure the public directory in `firebase.json`. Verify the selected project and site before publishing. To deploy just Hosting, use `firebase deploy --only hosting`. See the [Spark plan example](https://github.com/posva/nuxt--vuefire-example-spark-plan).

### Client-only app

Set `ssr: false` in `nuxt.config.ts` and run `npx nuxt generate`. Configure the host to serve `index.html` for client-side routes so a direct visit to a nested URL works. Use browser Auth without session cookies on a purely static host.

<a id="Blaze-plan"></a>

## Server deployment

For a [Node server](https://nuxt.com/docs/4.x/getting-started/deployment), use Node.js 22 or newer. Configure the [environment](./environment-variables.md) before building. With the default Node preset, preview the result locally.

```sh
npm run build
node .output/server/index.mjs
```

On **Firebase App Hosting**, follow [Nuxt's Firebase deployment guide](https://nuxt.com/deploy/firebase). For server plugins that use the runtime service account, set `vuefire.useRole: true` and check the account's permissions. Test [session creation](./auth.md#Check-the-session-endpoint) on the deployed origin.

### Firebase Hosting with Cloud Functions

If you host the server in Cloud Functions, use the Firebase Nitro preset and configure Hosting rewrites to your function. Follow the [Nuxt preset instructions](https://nuxt.com/deploy/firebase) for the output paths, region and runtime. See the [Blaze plan example](https://github.com/posva/nuxt--vuefire-example-blaze-plan).

```sh
npx nuxt build --preset=firebase
```

### Custom Nitro Preset

If your project supplies a custom entry point, select that preset in `nitro.preset` instead of passing `--preset=firebase`. Check that the exported function name matches your Hosting rewrite. Build and test that specific preset before deploying.

## Route Rules

Prerender a public page only when every visitor should see the same initial content. Leave personalized routes on the server with session verification or render them in the browser.

```ts
export default defineNuxtConfig({
  routeRules: {
    '/about': { prerender: true },
    '/dashboard/**': { ssr: false },
  },
})
```

## Verify a release

- Open a public URL directly and confirm the first response has the expected content.
- Sign in and reload a protected route. Check that authenticated responses carry `Cache-Control: private, no-store` and that your proxy respects it.
- Sign out and revisit that route. Check that it redirects or shows signed-out content.
- Verify the intended Firebase project and ensure the deployed build contains no emulator addresses or App Check debug tokens.
