# [1.3.0](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@1.2.0...nuxt-vuefire@1.3.0) (2026-12-20)

🎄 **Happy Christmas and Happy New Year!** 🎉

Thank you for testing VueFire, sharing bug reports and helping each other out this year. In 2027, we’ll be spending more time developing VueFire and its Nuxt module. Two things we’re excited to work on are support for named Firestore databases and Firebase Auth tenants. You can follow along on our [2027 roadmap](https://github.com/vuejs/vuefire/issues/1701).

Nuxt VueFire 1.3 preserves anonymous sessions during server rendering. It also rejects a sign-in if a newer sign-in or sign-out supersedes it while the module is preparing the session cookie request. Upgrade both packages together with `npm install nuxt-vuefire@1.3.0 vuefire@3.4.0`.

### ⚠ BREAKING CHANGES

- Nuxt VueFire 1.3 requires `vuefire >=3.4.0`.
- Nuxt 3.6.2 or newer is required, the earliest tested version that hydrates Firestore timestamps correctly. The module is disabled on older versions, so importing its composables from `#imports` can fail the build ([#1675](https://github.com/vuejs/vuefire/pull/1675)) ([a3fb56e](https://github.com/vuejs/vuefire/commit/a3fb56e620f32b1637f9af292fad7b9a17153963))

### Features

- **nuxt:** set `firestorePayload: false` to skip Firestore payload handlers while preserving document IDs. Keep the default if your Nuxt payload can contain Firestore values such as `Timestamp`, even when only server code creates them ([#1689](https://github.com/vuejs/vuefire/pull/1689)) ([183cd00](https://github.com/vuejs/vuefire/commit/183cd0098f6a2a04eecfb48174c9d7067a861dd7))
- **ssr:** automatically enable VueFire’s Vite plugin when Firestore payloads are enabled ([#1690](https://github.com/vuejs/vuefire/pull/1690)) ([26d1af8](https://github.com/vuejs/vuefire/commit/26d1af83891b123738fd2c28f209a84b6e2f7800))

### Bug Fixes

- **auth:** reject a sign-in with `auth/login-blocked` when a newer sign-in or sign-out supersedes it during session cookie preparation. Handle the rejection before redirecting ([#1696](https://github.com/vuejs/vuefire/pull/1696)) ([fa16098](https://github.com/vuejs/vuefire/commit/fa1609802228be1756d44990a163e4c7e20d4f92))
- **auth:** render pages for signed-out visitors without Admin credentials ([#1672](https://github.com/vuejs/vuefire/pull/1672)) ([1993179](https://github.com/vuejs/vuefire/commit/199317946333bfb313994866419f38be0deafdff))
- **auth:** initialize Auth in Nuxt tests that load Firebase's Node SDK without having to disable the browser resolver ([#1681](https://github.com/vuejs/vuefire/pull/1681)) ([a1cfd9e](https://github.com/vuejs/vuefire/commit/a1cfd9e43413d069f2b85f60123f2224caea719d))
- **auth:** share the app’s Auth instance with components in Nuxt layers that install their own copy of VueFire ([#1682](https://github.com/vuejs/vuefire/pull/1682)) ([9a4c970](https://github.com/vuejs/vuefire/commit/9a4c97011512b436639873175b963b4b4adb9aca))
- **auth:** prevent `getCurrentUser()` from hanging in route middleware on the first navigation with an empty Vite cache ([#1692](https://github.com/vuejs/vuefire/pull/1692)) ([c32165a](https://github.com/vuejs/vuefire/commit/c32165a356a94228f3cff35777df02db1e00ce79))
- **auth:** preserve `isAnonymous` for anonymous Firebase users during SSR and hydration ([#1694](https://github.com/vuejs/vuefire/pull/1694)) ([3268941](https://github.com/vuejs/vuefire/commit/3268941a23708cfecd0bd1cc3cf494ba77bcbfa4))
- **dependencies:** install `consola` with the Nuxt module so it loads even when dependencies are not hoisted ([#1685](https://github.com/vuejs/vuefire/pull/1685)) ([42bef34](https://github.com/vuejs/vuefire/commit/42bef3417a870760cef2b1f5ccf4b16a621b8381))
- **emulators:** pass the project ID to the Admin SDK, so session cookies can be verified with the Auth emulator ([#1672](https://github.com/vuejs/vuefire/pull/1672)) ([1993179](https://github.com/vuejs/vuefire/commit/199317946333bfb313994866419f38be0deafdff))
- **emulators:** do not connect to the Auth emulator when `auth.enabled` is `false` ([#1672](https://github.com/vuejs/vuefire/pull/1672)) ([1993179](https://github.com/vuejs/vuefire/commit/199317946333bfb313994866419f38be0deafdff))
- **ssr:** preserve the signed-in Firebase app after `await` in Nuxt middleware and plugins with VueFire 3.4.0 on servers with native `AsyncLocalStorage` ([#1695](https://github.com/vuejs/vuefire/pull/1695)) ([9f253cc](https://github.com/vuejs/vuefire/commit/9f253cca447f7da5c0914501b5df14b92863e3c3))

# [1.2.0](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@1.1.2...nuxt-vuefire@1.2.0) (2026-12-15)

Nuxt VueFire 1.2 adds support for Firebase 13 and Firebase Admin 14 and changes how sessions are verified. It includes all changes since 1.1.2. Upgrade both packages together with `npm install nuxt-vuefire@1.2.0 vuefire@3.3.0` and check the [breaking changes of VueFire 3.3](https://github.com/vuejs/vuefire/blob/v3.3.0/CHANGELOG.md) too.

Thanks to [Qedix by Qohere](https://qedix.qohere.ai) ([@qedix](https://github.com/qedix)) for reporting the cross-request SSR data leak, the CSRF at `/api/__session` and the exposure of `stsTokenManager` in `__NUXT_DATA__`, and to Darrel Herbst, Dominic and Esma Aydoğdu for their contributions.

### ⚠ BREAKING CHANGES

- Node.js 22 or newer and `vuefire@>=3.3.0` are required. The beta of VueFire is not enough.
- **auth:** pages rendered on the server check if the session was revoked. This needs permission to read Firebase Auth users and adds a request for valid sessions. To skip the check, set `checkRevoked`. Revoked sessions then stay valid until they expire.

  ```ts
  export default defineNuxtConfig({
    vuefire: {
      auth: {
        enabled: true,
        sessionCookie: { checkRevoked: false },
      },
    },
  })
  ```

- **auth:** `/api/__session` only accepts JSON requests from the same origin and answers others with `403`. Behind a proxy, forward `X-Forwarded-Host` and `X-Forwarded-Proto`.
- **auth:** `/api/__session` answers with `401` instead of `301` if the ID token is older than five minutes, and with `500` instead of `401` if the cookie cannot be created.
- **auth:** `nuxtApp.payload.vuefireUser` only contains the profile of the user. The same applies to `useCurrentUser()` until Firebase Auth has loaded in the browser. Tokens and the API key are no longer included.
- **auth:** pages rendered for a signed-in user are sent with `Cache-Control: private, no-store`.
- **auth:** on the server, the auto-imported `useCurrentUser()` must be called with access to the Nuxt context, like `getCurrentUser()`. Use it in plugins, middleware and setup, or inside `nuxtApp.runWithContext()`.
- **emulators:** in production, only `VUEFIRE_EMULATORS=true` enables the emulators. Other values, like `1`, no longer do.
- **app-check:** `appCheck.debug` and `VUEFIRE_APPCHECK_DEBUG` are ignored in production.

### Security

- **ssr:** isolate the state of each request and release it after rendering ([7b41f7f](https://github.com/vuejs/vuefire/commit/7b41f7ff9fcb6c3546e5117ebe7fb5e2bcd577c2))
- **auth:** remove tokens from the SSR payload and prevent caching of authenticated pages ([c4c06bc](https://github.com/vuejs/vuefire/commit/c4c06bc73c54fb9ca94fb4a78c8ec19d795d6bc4))
- **auth:** reject cross-site requests to `/api/__session` ([c7ce1e0](https://github.com/vuejs/vuefire/commit/c7ce1e093e1f8f82bdec766654ff58273332677d)) ([064bf80](https://github.com/vuejs/vuefire/commit/064bf807031d7f48f9b1bd7982542d63924b8299))
- **auth:** check session revocation by default ([33ebeda](https://github.com/vuejs/vuefire/commit/33ebeda6f72ba127aeb922769231606e488bb691)) ([168b7a6](https://github.com/vuejs/vuefire/commit/168b7a6a24e2b6db958032bd94151b762e5ce0ef))
- **auth:** reject deleted and disabled users ([063e28d](https://github.com/vuejs/vuefire/commit/063e28d59781f80b82ce87179f8a421b730699a7))
- **auth:** sanitize token errors ([9d6f334](https://github.com/vuejs/vuefire/commit/9d6f334cd6c6b6d1133d57a105425a37448f022e))
- **app-check:** keep debug credentials out of production and logs ([6d7de3d](https://github.com/vuejs/vuefire/commit/6d7de3d76decd9aefd7f703162455d88dd3764af))
- **emulators:** require an explicit opt-in in production ([778dc32](https://github.com/vuejs/vuefire/commit/778dc32d31496e4aa0dc4e70658614638b117004))

### Features

- support Firebase 13 ([#1658](https://github.com/vuejs/vuefire/pull/1658)) ([7b756b9](https://github.com/vuejs/vuefire/commit/7b756b94d3c7e8170e797c9705f9982993712379))
- support Firebase Admin 14 ([#1654](https://github.com/vuejs/vuefire/pull/1654)) ([e4e947b](https://github.com/vuejs/vuefire/commit/e4e947b1bd903f67d1bcd27aa530ddd438004e80))
- add `vuefire.useRole` to use the runtime service account on App Hosting ([#1651](https://github.com/vuejs/vuefire/pull/1651)) ([bda5471](https://github.com/vuejs/vuefire/commit/bda5471cfca80d15a043f3dcdc94e90753a8f8eb))
- support Nuxt Kit 4 ([5924cb7](https://github.com/vuejs/vuefire/commit/5924cb7b73f9cd6c89fdf47675773923e93ded14))
- **ssr:** round-trip Firestore binary, vector and BSON values ([2f875ad](https://github.com/vuejs/vuefire/commit/2f875adc9ed55d87e4923a28a2114d94190bdba8))

### Bug Fixes

- **auth:** clear the cookie with its configured path and attributes ([8644161](https://github.com/vuejs/vuefire/commit/86441615a679b0440f0089a2d322fb3ae1978658)) ([00fc02e](https://github.com/vuejs/vuefire/commit/00fc02ec18aba56c45f892fa1f3a80b3b183844f))
- **auth:** keep late requests from restoring a session after signing out. Signing out waits up to 30 seconds for a pending cookie update ([10ba2e5](https://github.com/vuejs/vuefire/commit/10ba2e5a41e6dfaeaf54780e19c4263834ad7821)) ([1301371](https://github.com/vuejs/vuefire/commit/1301371afac5da5d66ec250ca323028c894cb8a7)) ([561eec8](https://github.com/vuejs/vuefire/commit/561eec856e8b947cfe1f679c930550044f370684)) ([e0617f6](https://github.com/vuejs/vuefire/commit/e0617f65895dbdd7b6f04be3db7f96a11857ccf4))
- **auth:** reject invalid session tokens explicitly ([#1571](https://github.com/vuejs/vuefire/pull/1571)) ([4c5cc5a](https://github.com/vuejs/vuefire/commit/4c5cc5a1cc0a018fdebb74519e25320887b2d8e9))
- **auth:** set the cookie lifetime in seconds. `maxAge` only affects the cookie, the Firebase session always lasts five days ([#1660](https://github.com/vuejs/vuefire/pull/1660)) ([f1d2084](https://github.com/vuejs/vuefire/commit/f1d2084c9418fd283a8b80278d76dc00f219229b))
- **database:** share the Firebase app registry when several SDK copies are installed ([6718493](https://github.com/vuejs/vuefire/commit/6718493181b832cb2cba21789c359fa4ce48b219)) ([1b7764e](https://github.com/vuejs/vuefire/commit/1b7764ed35812591ac4baf4a213c82973f0a510c))
- honor inline credentials and explicit Admin options on managed deployments ([d009ccc](https://github.com/vuejs/vuefire/commit/d009ccc85c5c2eadb058000958b04d1b7d36957a)) ([5f6570d](https://github.com/vuejs/vuefire/commit/5f6570d6053113e48e79f7fcdb38338334e15f7b))
- **ssr:** handle missing request events ([24b0c2c](https://github.com/vuejs/vuefire/commit/24b0c2c7b68eae01d957ddad5c257b6c85934943))
- **ssr:** keep `firebase-admin` external in production builds ([2825808](https://github.com/vuejs/vuefire/commit/28258082ee8c23ac6b32861877d63ecd2a761fd1)) ([305daca](https://github.com/vuejs/vuefire/commit/305daca9c39751e0882a5209d3f16b193dda1a53)) ([6831603](https://github.com/vuejs/vuefire/commit/6831603511c595313bd88d6603f322f4f304c8a0))
- **ssr:** load Admin SDK exports in Vite ([#1659](https://github.com/vuejs/vuefire/pull/1659)) ([e63c0ba](https://github.com/vuejs/vuefire/commit/e63c0ba33fb88cd7d620c857d2a1effb29ce79b5))
- register Vite settings through Nuxt Kit ([c7cb52a](https://github.com/vuejs/vuefire/commit/c7cb52aff3b12c8998ed11a0a4ea4d364a372434))
- remove `lodash-es` ([c0cde9c](https://github.com/vuejs/vuefire/commit/c0cde9c8b3b9c1dedef82baa68cd506e159d80f6))

# [1.2.0-beta.0](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@1.1.2...nuxt-vuefire@1.2.0-beta.0) (2026-12-13)


### Bug Fixes

* **nuxt:** clear session cookies at their configured path ([8644161](https://github.com/vuejs/vuefire/commit/86441615a679b0440f0089a2d322fb3ae1978658))
* **nuxt:** load Admin SDK exports in Vite SSR ([e63c0ba](https://github.com/vuejs/vuefire/commit/e63c0ba33fb88cd7d620c857d2a1effb29ce79b5)), closes [vuejs/vuefire#1659](https://github.com/vuejs/vuefire/issues/1659)
* **nuxt:** preserve sessions when token verification is unavailable ([07cc9e0](https://github.com/vuejs/vuefire/commit/07cc9e05713e0a615b5c9f2af9e197d53a6aa962))
* **nuxt:** register Vite settings through Nuxt Kit ([c7cb52a](https://github.com/vuejs/vuefire/commit/c7cb52aff3b12c8998ed11a0a4ea4d364a372434))
* **nuxt:** reject invalid session tokens explicitly ([4c5cc5a](https://github.com/vuejs/vuefire/commit/4c5cc5a1cc0a018fdebb74519e25320887b2d8e9)), closes [vuejs/vuefire#1571](https://github.com/vuejs/vuefire/issues/1571)
* **nuxt:** set the session cookie lifetime in seconds ([f1d2084](https://github.com/vuejs/vuefire/commit/f1d2084c9418fd283a8b80278d76dc00f219229b)), closes [vuejs/vuefire#1660](https://github.com/vuejs/vuefire/issues/1660)
* **nuxt:** skip emulator App Check without explicit credentials ([a55eda7](https://github.com/vuejs/vuefire/commit/a55eda7e166e8994fa9fc4c3c54f865da7b46052))
* **ssr:** round-trip Firestore binary, vector and BSON values ([2f875ad](https://github.com/vuejs/vuefire/commit/2f875adc9ed55d87e4923a28a2114d94190bdba8))


### Features

* **firebase:** support Firebase 13 and preserve SDK values ([7b756b9](https://github.com/vuejs/vuefire/commit/7b756b94d3c7e8170e797c9705f9982993712379)), closes [vuejs/vuefire#1658](https://github.com/vuejs/vuefire/issues/1658)
* **nuxt:** enable App Hosting runtime credentials ([bda5471](https://github.com/vuejs/vuefire/commit/bda5471cfca80d15a043f3dcdc94e90753a8f8eb)), closes [vuejs/vuefire#1651](https://github.com/vuejs/vuefire/issues/1651)
* **nuxt:** support Firebase Admin 14 on Node 22+ (`engines.node: ">=22"`) ([e4e947b](https://github.com/vuejs/vuefire/commit/e4e947b1bd903f67d1bcd27aa530ddd438004e80)), closes [vuejs/vuefire#1654](https://github.com/vuejs/vuefire/issues/1654)


### Dependencies

* **nuxt:** raise `lodash-es` (`^4.18.1`) and `strip-json-comments` (`^5.1.0`) runtime floors ([88c87ed](https://github.com/vuejs/vuefire/commit/88c87eda029c7d0cdbb79cda917f95f9992474d5)) ([#1664](https://github.com/vuejs/vuefire/pull/1664))



## [1.1.2](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@1.1.1...nuxt-vuefire@1.1.2) (2026-04-15)



## [1.1.1](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@1.1.0...nuxt-vuefire@1.1.1) (2026-04-15)

- Support firebase-functions 7

## [1.1.0](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@1.0.5...nuxt-vuefire@1.1.0) (2025-07-20)

### Features

- **nuxt:** allow Firebase 12 ([#1632](https://github.com/vuejs/vuefire/issues/1632)) ([5139259](https://github.com/vuejs/vuefire/commit/5139259cdc8bc38ec0ac711408672a5714d8a9ef))
- support Firebase 12 ([#1629](https://github.com/vuejs/vuefire/issues/1629)) ([3b2405f](https://github.com/vuejs/vuefire/commit/3b2405f027e17902044d4be5887d811c9dc39f7c))

## [1.0.5](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@1.0.5-beta.1...nuxt-vuefire@1.0.5) (2024-12-18)

### Features

- support latest firebase ([062c044](https://github.com/vuejs/vuefire/commit/062c0441903d3b8f9b6467e292a896ff4aed0cd1))

## [1.0.4](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@1.0.3...nuxt-vuefire@1.0.4) (2024-08-16)

### Bug Fixes

- **types:** augment `vue` rather than `@vue/runtime-core` ([#1565](https://github.com/vuejs/vuefire/issues/1565)) ([ad462bd](https://github.com/vuejs/vuefire/commit/ad462bdbf7614927b6fd2511aba7620a806ced23))

## [1.0.3](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@1.0.2...nuxt-vuefire@1.0.3) (2024-07-13)

### Bug Fixes

- **nuxt:** use `lodash.template` directly to compile templates ([#1525](https://github.com/vuejs/vuefire/issues/1525)) ([f62ba9c](https://github.com/vuejs/vuefire/commit/f62ba9c1dcb91a26753af468ea550400ebc150bf))
- opt in to `import.meta.*` properties ([#1514](https://github.com/vuejs/vuefire/issues/1514)) ([2e81d21](https://github.com/vuejs/vuefire/commit/2e81d21420637a711574c1820c7170c331dda57c))

### Features

- upgrade firebase support ([20f7cc3](https://github.com/vuejs/vuefire/commit/20f7cc3a64441d9ebe86624dac7e50203f92bd12)), closes [#1554](https://github.com/vuejs/vuefire/issues/1554)

## [1.0.2](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@1.0.1...nuxt-vuefire@1.0.2) (2024-02-23)

## [1.0.1](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@1.0.0...nuxt-vuefire@1.0.1) (2024-01-03)

### Bug Fixes

- **nuxt:** ensure client only plugin ([4514650](https://github.com/vuejs/vuefire/commit/4514650ef92aa39580c06d0a2814f7b985e62db5))
- **nuxt:** give plugins `.mjs` extension so they're processed ([#1479](https://github.com/vuejs/vuefire/issues/1479)) ([e51ab1a](https://github.com/vuejs/vuefire/commit/e51ab1a06640901bb143ec2f48b0d9ddc899dc65))

# [1.0.0](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.4.1...nuxt-vuefire@1.0.0) (2023-12-01)

### Features

- **auth:** allow customizing auth initialization ([28e9409](https://github.com/vuejs/vuefire/commit/28e940914dadc42878a25c2ff031aa9992ab8a3e)), closes [vuejs/vuefire#1351](https://github.com/vuejs/vuefire/issues/1351)
- **auth:** allow customizing cookie options ([3a18102](https://github.com/vuejs/vuefire/commit/3a18102b193932e35df70325325491a0d4a3b632)), closes [vuejs/vuefire#1458](https://github.com/vuejs/vuefire/issues/1458)
- **emulators:** auto detect with running API ([1e260b9](https://github.com/vuejs/vuefire/commit/1e260b93c77aed7eef5f827eb162fe1a9d63fb44)), closes [vuejs/vuefire#1429](https://github.com/vuejs/vuefire/issues/1429)

### Performance Improvements

- remove unnecessary JSON.parse/stringify ([75fccf0](https://github.com/vuejs/vuefire/commit/75fccf0b034e56af82d0316887a6b9885730cefd))

## [0.4.1](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.4.0...nuxt-vuefire@0.4.1) (2023-11-08)

### Bug Fixes

- **nuxt:** import nuxt composables from #imports ([#1457](https://github.com/vuejs/vuefire/issues/1457)) ([7e1a273](https://github.com/vuejs/vuefire/commit/7e1a273e9cff683208f2c10e7755e2a65f1cd615))

# [0.4.0](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.3.1...nuxt-vuefire@0.4.0) (2023-10-02)

### Code Refactoring

- remove deprecated serviceAccount ([4144bd8](https://github.com/vuejs/vuefire/commit/4144bd80999f78904cc1b58e1a26dd3df3ccf6b7))

### Features

- **auth:** disable sessionCookie by default ([4281242](https://github.com/vuejs/vuefire/commit/4281242e3a413b775f6b71727f94ef2ee21d3eea))

### BREAKING CHANGES

- **auth:** The session cookie feature is now disabled by default.
  It must be explicitly enabled alongside `auth`. If you were using SSR,
  change your `vuefire` config in `nuxt.config.ts`:

```diff
-  auth: true,
+  auth: {
+    enabled: true,
+    sessionCookie: true,
+  },
```

Or, if you were already using `auth.enabled`:

```diff
-  auth: { enabled: true },
+  auth: {
+    enabled: true,
+    sessionCookie: true,
+  },
```

- Removed deprecated `admin.serviceAccount` option. Refer
  to the previous version for migration instructions.

## [0.3.1](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.3.0...nuxt-vuefire@0.3.1) (2023-10-02)

### Bug Fixes

- **ssr:** stricter payload plugin ([1c22769](https://github.com/vuejs/vuefire/commit/1c22769450c648e726fc95fe74eca8adfee7713a))

### Features

- **logs:** log cookie endpoint ([04b006b](https://github.com/vuejs/vuefire/commit/04b006bd2efc2c716341e6f93b96981ddcbc2832))

# [0.3.0](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.2.19...nuxt-vuefire@0.3.0) (2023-09-13)

### Bug Fixes

- remove duplication of configs ([81c613c](https://github.com/vuejs/vuefire/commit/81c613c32fbd6a96e1bdb85e5d47fd1fafb4c6bb)), closes [vuejs/vuefire#1411](https://github.com/vuejs/vuefire/issues/1411)

## [0.2.19](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.2.18...nuxt-vuefire@0.2.19) (2023-09-06)

This version contains no changes.

## [0.2.18](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.2.17...nuxt-vuefire@0.2.18) (2023-08-28)

### Bug Fixes

- use VueFire plugin without auth ([82ce282](https://github.com/vuejs/vuefire/commit/82ce28210a6faded4caeac84ef0b34204ad7320c))

### Features

- **auth:** allow turning off session cookie ([9af5c99](https://github.com/vuejs/vuefire/commit/9af5c997f083b2817fdcab0397ef7ae734778481))
- expose options type ([def6241](https://github.com/vuejs/vuefire/commit/def6241b5e03f6cc1a22f373c820cdf318a4130b))
- **nuxt:** Add storage composables auto-imports ([#1384](https://github.com/vuejs/vuefire/issues/1384)) ([b4ffc4e](https://github.com/vuejs/vuefire/commit/b4ffc4e7ee5478e5cad05014c16d095646ee84c1))

## [0.2.17](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.2.16...nuxt-vuefire@0.2.17) (2023-08-17)

### Bug Fixes

- wrong handling of auth sessions ([9636336](https://github.com/vuejs/vuefire/commit/96363364876dc7fa9095ea8acf64dd11e89d8887)), closes [#1410](https://github.com/vuejs/vuefire/issues/1410)

## [0.2.16](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.2.15...nuxt-vuefire@0.2.16) (2023-08-16)

### Bug Fixes

- **ssr:** apply multiple reducers for complex data ([eb00e3e](https://github.com/vuejs/vuefire/commit/eb00e3edacded285e9272352ea39478c36448a36))

### Features

- **emulators:** allow disabling emulators with env variable ([ce1c02c](https://github.com/vuejs/vuefire/commit/ce1c02c7abfa799a399e112a0116c6f56f53c2de))

## [0.2.15](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.2.14...nuxt-vuefire@0.2.15) (2023-08-16)

### Bug Fixes

- **admin:** avoid deleting stale apps on get ([1596a52](https://github.com/vuejs/vuefire/commit/1596a528992590ed1acd9f39fd42b840cfbad1cb))
- correctly preserve id ([f9b0ef5](https://github.com/vuejs/vuefire/commit/f9b0ef52c6aebf0d3ca7108fb85d488116f660d7))

## [0.2.14](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.2.13...nuxt-vuefire@0.2.14) (2023-08-13)

### Bug Fixes

- **nuxt:** use fork of lru-cache ([a11bf4c](https://github.com/vuejs/vuefire/commit/a11bf4cc039468a1251545dfd3cd903c11632eae))

### Features

- **app-check:** disable with emulators and no service account ([76c8b21](https://github.com/vuejs/vuefire/commit/76c8b2117c1af3351c7989d2d07dbfbc2a3fd661))

## [0.2.13](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.2.12...nuxt-vuefire@0.2.13) (2023-08-01)

### Bug Fixes

- **emulators:** activate without enabled option in dev ([c2c7267](https://github.com/vuejs/vuefire/commit/c2c7267953913ee92a09087e6734f24dbc8bb4f3))
- **emulators:** do not crash without firebase.json file ([e68977b](https://github.com/vuejs/vuefire/commit/e68977bb7e554805358a0203c06148b9defdb58f))
- **emulators:** pass client side option to hide auth warning ([8424077](https://github.com/vuejs/vuefire/commit/8424077c8817a902a89f026551ba5de712d25c5b))
- **ssr:** serialize non enumerable id ([fa2778a](https://github.com/vuejs/vuefire/commit/fa2778a51145491240c5f2b6140375ae4b01dc10)), closes [vuejs/vuefire#1398](https://github.com/vuejs/vuefire/issues/1398)

### Features

- **app-check:** allow debug in production with VUEFIRE_APPCHECK_DEBUG ([fd5db49](https://github.com/vuejs/vuefire/commit/fd5db491e2da0e112c5b9d0501b7e63561066642))
- **emulators:** warn if firebase.json file is missing ([06f7d70](https://github.com/vuejs/vuefire/commit/06f7d70f7056aa0677c2e208126416cb14b9c594))

## [0.2.12](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.2.11...nuxt-vuefire@0.2.12) (2023-07-25)

### Bug Fixes

- **app-check:** avoid picking up variable in prod ([f7b956d](https://github.com/vuejs/vuefire/commit/f7b956da8fd287517c500af92b39e26b846af322))

### Features

- **app-check:** automatically pick up env variable ([ea864a6](https://github.com/vuejs/vuefire/commit/ea864a6b68f509c876d3ec5400b2931c31355d59))
- **app-check:** warn user against production leak appcheck ([5f140cd](https://github.com/vuejs/vuefire/commit/5f140cdf145e7ea82a1727d36ebec3b7c3f27223))

## [0.2.11](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.2.10...nuxt-vuefire@0.2.11) (2023-07-20)

### Bug Fixes

- **emulators:** activate if emulators is present in config ([c9a5c0e](https://github.com/vuejs/vuefire/commit/c9a5c0e6ba6cbbbe09790939901aeeb364f51a80))

## [0.2.10](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.2.9...nuxt-vuefire@0.2.10) (2023-07-20)

### Bug Fixes

- **emulator:** ensure projectId with Emulators ([7ffdbce](https://github.com/vuejs/vuefire/commit/7ffdbce403397afacab9a3ec6e0c4283acfa2e7c))

## [0.2.9](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.2.8...nuxt-vuefire@0.2.9) (2023-07-20)

### Features

- **emulators:** allow passing options to auth ([9f5fc27](https://github.com/vuejs/vuefire/commit/9f5fc27ab9382907b96d197318ea961dcd8c87aa))
- **emulators:** improve warning for missing host ([c076c1b](https://github.com/vuejs/vuefire/commit/c076c1bd0e45cec91f1c9059be61e23b7d62efce))
- **emulator:** work without a service account ([6b34f36](https://github.com/vuejs/vuefire/commit/6b34f3683d550b8083514645128ba0106c833d48))

## [0.2.8](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.2.7...nuxt-vuefire@0.2.8) (2023-07-20)

### Bug Fixes

- **emulator:** missing storage ([bfd93bc](https://github.com/vuejs/vuefire/commit/bfd93bc5112d6fc541023326cc0f6b5825febd5d))

### Features

- add emulators support ([7f86fa7](https://github.com/vuejs/vuefire/commit/7f86fa7e4f7df10336be120e456e7a56cdf0f02d))
- avoid enabling auth emulator without auth ([6ee1c49](https://github.com/vuejs/vuefire/commit/6ee1c49df234a5b86311421239a12fe496a75b4d))
- **emulators:** extra logs to warn user ([728f811](https://github.com/vuejs/vuefire/commit/728f8112cf64f23c0aee3a8256e5d6963cc4d950))
- **logs:** use consola for logs ([f802558](https://github.com/vuejs/vuefire/commit/f8025587aaf3ba4d533ea2d1768d1d96c6799662))

## [0.2.7](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.2.6...nuxt-vuefire@0.2.7) (2023-07-16)

### Bug Fixes

- **auth:** only apply ssr modules when needed ([671f973](https://github.com/vuejs/vuefire/commit/671f973edd83560e781fd94e89c78ac6748ce847)), closes [vuejs/vuefire#1389](https://github.com/vuejs/vuefire/issues/1389)

## [0.2.6](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.2.5...nuxt-vuefire@0.2.6) (2023-07-13)

### Bug Fixes

- **api:** mutualize admin sdk initialization ([4169e8d](https://github.com/vuejs/vuefire/commit/4169e8d534129f78df6bf04025447913919a870c))

## [0.2.5](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.2.4...nuxt-vuefire@0.2.5) (2023-07-13)

### Bug Fixes

- **auth:** correct verification of token id ([fd2050b](https://github.com/vuejs/vuefire/commit/fd2050b2c62465e554df16937aeecb4ce0c5e8bf))
- **ssr:** create user only with auth activated ([078c3ac](https://github.com/vuejs/vuefire/commit/078c3ac9563e5e9788036cc717c4f458a4d9193c))

### Features

- **warn:** doc to docs ([3eec751](https://github.com/vuejs/vuefire/commit/3eec751b31d7e6bc6c6c98cd39d54fa3f775e3b5))

## [0.2.4](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.2.3...nuxt-vuefire@0.2.4) (2023-07-13)

This release contains no changes.

## [0.2.3](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.2.2...nuxt-vuefire@0.2.3) (2023-07-13)

### Bug Fixes

- **auth:** authenticated requests on server ([617edfe](https://github.com/vuejs/vuefire/commit/617edfe8653c22c5e4baaa8d148ff81049bbdf05)), closes [#1310](https://github.com/vuejs/vuefire/issues/1310)
- up compatibility requirement ([04795b0](https://github.com/vuejs/vuefire/commit/04795b0613b6ce342c239d36edcf6bffe2e50e0b))

## [0.2.2](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.2.1...nuxt-vuefire@0.2.2) (2023-07-12)

### Features

- **ssr:** revive TimeStamp and GeoPoint ([deb2fab](https://github.com/vuejs/vuefire/commit/deb2fabb355c1ffcc8acccfb39784f114e497e6d))
- support firebase 10 ([3f9853b](https://github.com/vuejs/vuefire/commit/3f9853bfedad80a415c5bff2d96697ca1b2aa199)), closes [#1385](https://github.com/vuejs/vuefire/issues/1385)

## [0.2.1](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.2.0...nuxt-vuefire@0.2.1) (2023-07-10)

### Bug Fixes

- **auth:** avoid errors when user is logged out ([238fd65](https://github.com/vuejs/vuefire/commit/238fd65b06a4727c72e793fbe3fe39105262873f))

### Features

- **ssr:** handles TimeStamps ([9559e71](https://github.com/vuejs/vuefire/commit/9559e71b307fcc60545b9dd9b4d8d0ee47d3894a))

# [0.2.0](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.1.6...nuxt-vuefire@0.2.0) (2023-07-07)

### Bug Fixes

- allow passing GOOGLE_APPLICATION_CREDENTIALS env variable ([693af39](https://github.com/vuejs/vuefire/commit/693af39a1e086743c2038cde805a6b70d28696b0))

Deprecate `vuefire.admin.serviceAccount` in favor of the environment variable `GOOGLE_APPLICATION_CREDENTIALS`. See the updated [documentation](https://vuefire.vuejs.org/nuxt/getting-started.html#configuration) for more details.
This allows to align better with how the application can be safely deployed to production.

### Features

- **admin:** add user to event context ([67dbffd](https://github.com/vuejs/vuefire/commit/67dbffdefe3a5edc51f2bc251fb0e5c4e539fba7))
- resolve service account path from env variable ([22938c7](https://github.com/vuejs/vuefire/commit/22938c748df6498e124690b4db142b63763a1d9a))

## [0.1.6](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.1.5...nuxt-vuefire@0.1.6) (2023-02-26)

This release contains no changes

## [0.1.5](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.1.4...nuxt-vuefire@0.1.5) (2023-01-17)

This release contains no changes

## [0.1.4](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.1.3...nuxt-vuefire@0.1.4) (2023-01-15)

### Bug Fixes

- **auth:** only add mint cookie endpoint with admin sdk ([b81dff0](https://github.com/vuejs/vuefire/commit/b81dff0a64e8229da0c2124b676971846317cb15))

### Features

- reword warn ([ce54d91](https://github.com/vuejs/vuefire/commit/ce54d91191c864edb5beaf1e78c3361af70e061f))

## [0.1.3](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.1.2...nuxt-vuefire@0.1.3) (2023-01-13)

### Bug Fixes

- refactor cookie name var ([59ad275](https://github.com/vuejs/vuefire/commit/59ad27595fac503ecbf0d6d9327dc4e3cc73afa5))

## [0.1.2](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.1.1...nuxt-vuefire@0.1.2) (2023-01-13)

### Bug Fixes

- use file to avoid weird errors ([55e6a9e](https://github.com/vuejs/vuefire/commit/55e6a9e4e5f07362fa25cc17f60e0529ccc990d0))

## [0.1.1](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.1.0...nuxt-vuefire@0.1.1) (2023-01-13)

### Bug Fixes

- should not import from firebase-admin if not used ([50a4c53](https://github.com/vuejs/vuefire/commit/50a4c5320b7ed27d438caeeb695821e263c5940e))

# [0.1.0](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.0.19...nuxt-vuefire@0.1.0) (2023-01-12)

### Bug Fixes

- handle more service account cases ([c9461ef](https://github.com/vuejs/vuefire/commit/c9461efcdf06017d8c347d2d8355e677a93ca6a1))
- workaround vite resolving issue ([86c276e](https://github.com/vuejs/vuefire/commit/86c276edff2a56d5528b1c37beac2c6a422540dc))

### Code Refactoring

- rename admin.config to admin.options ([c1ba636](https://github.com/vuejs/vuefire/commit/c1ba636a0df68d32f7f8441021dcbd604755764b))

### Features

- improve ssr + admin check ([6698c04](https://github.com/vuejs/vuefire/commit/6698c045080bfbe39681fb5d350eaf5cbfb7efe4))
- mark nuxt-vuefire logs ([1fe0307](https://github.com/vuejs/vuefire/commit/1fe03073f74eb5a2615d2595af27e2aff7eba4b4))

### BREAKING CHANGES

- rename `admin.config` to `admin.options`

## [0.0.19](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.0.18...nuxt-vuefire@0.0.19) (2023-01-06)

- dependencies updated

## [0.0.18](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.0.17...nuxt-vuefire@0.0.18) (2022-12-27)

### Bug Fixes

- temporary workaround for non ssr app ([1db0058](https://github.com/vuejs/vuefire/commit/1db0058bb40e883d547363a980936f5f242c2f29))

## [0.0.17](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.0.16...nuxt-vuefire@0.0.17) (2022-12-16)

### Bug Fixes

- move logging utils within runtime ([79e3604](https://github.com/vuejs/vuefire/commit/79e36042beb416ca4262f896ecee3064f8395227))

## [0.0.16](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.0.15...nuxt-vuefire@0.0.16) (2022-12-16)

### Bug Fixes

- wrong logging ([db81a3e](https://github.com/vuejs/vuefire/commit/db81a3e5999fe9f75ef6fbb5c7bf0864b20d6ccc))

## [0.0.15](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.0.14...nuxt-vuefire@0.0.15) (2022-12-16)

### Bug Fixes

- **auth:** auto import useCurrentUser ([a033e33](https://github.com/vuejs/vuefire/commit/a033e3314e10a3fd83e6d4cc7910c3afaa63b098))
- **auth:** cookie must be named \_\_session ([6f08cc0](https://github.com/vuejs/vuefire/commit/6f08cc0362bfe024312110246daee360bf02e3c2))

### Features

- add logs ([03b971e](https://github.com/vuejs/vuefire/commit/03b971eecf583c87c1ee8d49a2cd05a94cf25f03))
- **admin:** also check for FUNCTION_NAME env ([eb122b7](https://github.com/vuejs/vuefire/commit/eb122b775b9cb0c918e30aeecdb245166e511744))
- **admin:** make options optional ([64a5e50](https://github.com/vuejs/vuefire/commit/64a5e50fde4cd1047427db2162f758b056ed9f1f))

## [0.0.14](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.0.13...nuxt-vuefire@0.0.14) (2022-12-13)

### Bug Fixes

- **admin:** apply globals if present ([9e43384](https://github.com/vuejs/vuefire/commit/9e43384566fef9ff021fd5b6e33b71df1dc436c4))

### Performance Improvements

- avoid creating custom provider for nothing ([541a6c4](https://github.com/vuejs/vuefire/commit/541a6c4fc781dc2bcc30e45e3b0e2b545d4b629d))

## [0.0.13](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.0.12...nuxt-vuefire@0.0.13) (2022-12-13)

### Bug Fixes

- **auth:** avoid race conditions ([14c79ae](https://github.com/vuejs/vuefire/commit/14c79aefc2a3668b8f7b26d883e3d417a0ccbc1e)), closes [/github.com/firebase/firebase-js-sdk/blob/master/packages/auth/src/platform_browser/index.ts#L91](https://github.com//github.com/firebase/firebase-js-sdk/blob/master/packages/auth/src/platform_browser/index.ts/issues/L91)

### Features

- use env variables for admin app ([25e72c4](https://github.com/vuejs/vuefire/commit/25e72c4f83db3418e044fd65acd34d551f65ba40))

## [0.0.12](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.0.11...nuxt-vuefire@0.0.12) (2022-12-12)

### Bug Fixes

- add aliases to workaround vite issue ([15f4e50](https://github.com/vuejs/vuefire/commit/15f4e50a1fab273386ea9425626aa8e8fd0cb3a3))
- add templates to transpiled dirs ([9491488](https://github.com/vuejs/vuefire/commit/94914880033e7ddfd90978d0e06754f06fe84016))

## [0.0.11](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.0.10...nuxt-vuefire@0.0.11) (2022-12-12)

### Features

- **auth:** handle ssr ([567fd12](https://github.com/vuejs/vuefire/commit/567fd12bc7fa215d9facaf8a6aa114750a74d2b4))
- automatically fix resolve issue ([97f275a](https://github.com/vuejs/vuefire/commit/97f275a60e52a64e979aac96fb155272d2e026b1))
- **nuxt:** add auto imports ([bb9f2fd](https://github.com/vuejs/vuefire/commit/bb9f2fdc14daf2efe660f6bdf41d32e10eccde4b))
- **nuxt:** add auto imports app ([2bf116c](https://github.com/vuejs/vuefire/commit/2bf116c50f103760abded869e714a7075d58c737))
- **nuxt:** handle user context on the server and use LRU cache for apps ([a335c54](https://github.com/vuejs/vuefire/commit/a335c547a79b583d6ae967073dfd95ebe05e7954))
- **nuxt:** simplify getCurrentUser ([1abe9d9](https://github.com/vuejs/vuefire/commit/1abe9d99085e67ee703552d7e69acee2ad94c326))
- **nuxt:** split plugins and check options ot add them ([840ca8b](https://github.com/vuejs/vuefire/commit/840ca8b9f068f6ecabd2d08dfda56636cff9569a))
- useFirebaseApp in nuxt ([df57432](https://github.com/vuejs/vuefire/commit/df574325b8c08af044d8f7827615e1e79dd2bff3))

## [0.0.10](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.0.9...nuxt-vuefire@0.0.10) (2022-12-06)

- remove prepare script

## [0.0.9](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.0.8...nuxt-vuefire@0.0.9) (2022-12-06)

- add back runtime folder

## [0.0.8](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.0.7...nuxt-vuefire@0.0.8) (2022-12-06)

### Features

- **ssr:** fail on unknown provider ([366ccc0](https://github.com/vuejs/vuefire/commit/366ccc0583d384db060ac109df88e69f584e3c57))

## [0.0.7](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.0.6...nuxt-vuefire@0.0.7) (2022-12-05)

### Features

- **ssr:** use env credentials in prod ([4fadba7](https://github.com/vuejs/vuefire/commit/4fadba79076647ca80905320739ec2b0461af6f6))

## [0.0.6](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.0.5...nuxt-vuefire@0.0.6) (2022-12-01)

### Bug Fixes

- transpile vuefire ([61d3358](https://github.com/vuejs/vuefire/commit/61d335804b256e8c4c80903cd9cb6cf11b3a24fd))

## [0.0.5](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.0.4...nuxt-vuefire@0.0.5) (2022-12-01)

### Bug Fixes

- **ssr:** appcheck force app ([cd5168a](https://github.com/vuejs/vuefire/commit/cd5168a3f70b3d775d7e735aabc97d4b7878a3b0))

## [0.0.4](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.0.3...nuxt-vuefire@0.0.4) (2022-12-01)

### Bug Fixes

- **nuxt:** resolve without extension ([e44a2f4](https://github.com/vuejs/vuefire/commit/e44a2f45b206d8cae0fc7d62b0c4f08011f01085))

## [0.0.3](https://github.com/vuejs/vuefire/compare/nuxt-vuefire@0.0.2...nuxt-vuefire@0.0.3) (2022-12-01)

### Bug Fixes

- **nuxt:** remove postinstall script ([bda52ee](https://github.com/vuejs/vuefire/commit/bda52ee6e7dc24764a2d4b7873e3d7af0ee2d592))
- **nuxt:** use env config in prod ([e4d7978](https://github.com/vuejs/vuefire/commit/e4d7978bf816ca8a20058a2413c7bbad3970c8b7))

## 0.0.2 (2022-12-01)

### Bug Fixes

- **nuxt:** ensure plugin is added before router and navigation ([e644b85](https://github.com/vuejs/vuefire/commit/e644b854dd3e93a303726ed3c01486b58b35dc3f))
- **nuxt:** use #app imports ([c741854](https://github.com/vuejs/vuefire/commit/c7418548764c247c62b74312b95aa3e8cde91b26))

### Features

- **nuxt:** support admin-sdk appcheck ([70e69fe](https://github.com/vuejs/vuefire/commit/70e69fef78159d6d3e1ab7344ca8cf836811f1d6))

## <small>0.0.1 (2022-12-01)</small>

- feat(nuxt): support admin-sdk appcheck ([70e69fe](https://github.com/vuejs/vuefire/commit/70e69fe))
- refactor(nuxt): better options and wip app check ([8d2aa52](https://github.com/vuejs/vuefire/commit/8d2aa52))
- refactor(nuxt): wip ([54d374a](https://github.com/vuejs/vuefire/commit/54d374a))
- refactor(nuxt): work locally with workaround vite ([fc340cf](https://github.com/vuejs/vuefire/commit/fc340cf))
