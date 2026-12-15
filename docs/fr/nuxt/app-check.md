---
description: Configurez Firebase App Check dans Nuxt VueFire, choisissez un fournisseur reCAPTCHA et testez l’intégration en local.
---

# App Check dans Nuxt %{#App-Check-in-Nuxt}%

[Firebase App Check](https://firebase.google.com/docs/app-check) aide les services Firebase à reconnaître les requêtes provenant de votre application. Utilisez-le en complément de l’authentification et des Security Rules. Un jeton App Check valide n’identifie pas l’utilisateur connecté.

## Configurer le fournisseur %{#Configure-the-provider}%

Enregistrez votre application web dans la console Firebase et configurez [reCAPTCHA Enterprise](https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider) ou [reCAPTCHA v3](https://firebase.google.com/docs/app-check/web/recaptcha-provider). Copiez la clé de site publique de ce fournisseur dans votre configuration Nuxt existante.

```ts
export default defineNuxtConfig({
  vuefire: {
    // Gardez la configuration de votre application web Firebase, appId compris.
    appCheck: {
      provider: 'ReCaptchaEnterprise',
      key: 'your-public-site-key',
      isTokenAutoRefreshEnabled: true,
    },
  },
})
```

Pour reCAPTCHA v3, utilisez `provider: 'ReCaptchaV3'` et la clé de site correspondante. Le module initialise App Check pour vous. Ne mettez pas de clés secrètes dans `vuefire.appCheck`, car Nuxt expose ces paramètres au navigateur.

## Rendu côté serveur %{#Server-rendering}%

Le plugin serveur a besoin de l’[Admin SDK](./environment-variables.md#Admin-SDK) et de `vuefire.config.appId`. Vérifiez que le compte peut signer des jetons. Contrôlez les requêtes issues du premier rendu côté serveur comme celles des navigations suivantes dans le navigateur avant d’activer l’application stricte dans Firebase.

## Jetons de débogage %{#Debug-Tokens}%

En développement local, définissez `debug: true` dans `appCheck`. Ouvrez la console du navigateur et enregistrez le jeton généré dans Firebase, sous **App Check → Apps → Manage debug tokens**. Rechargez votre application et relancez la lecture.

Vous pouvez aussi fournir [`FIREBASE_APPCHECK_DEBUG_TOKEN`](./environment-variables.md#AppCheck) dans un environnement de développement privé. Les identifiants de débogage parviennent jusqu’au navigateur de développement. Gardez les jetons et les builds de débogage privés, et révoquez tout jeton exposé. Consultez le [guide du fournisseur de débogage de Firebase](https://firebase.google.com/docs/app-check/web/debug-provider).

Les builds de production désactivent le débogage même si un jeton de débogage est défini. Avec les émulateurs et sans identifiants Admin explicites, le module désactive App Check. Une lecture réussie sur l’émulateur ne suffit pas à vérifier l’application stricte.

Pour une application Vue sans Nuxt, suivez la [configuration du plugin Vue](/fr/guide/app-check.md).
