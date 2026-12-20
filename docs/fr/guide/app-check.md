---
description: Configurez Firebase App Check pour une application Vue avec VueFire et testez les requêtes vérifiées pendant le développement local.
---

# Firebase App Check %{#Firebase-App-Check}%

[App Check](https://firebase.google.com/docs/app-check) aide Firebase à vérifier que les requêtes proviennent bien de votre application. Utilisez l’authentification pour identifier les utilisateurs et les Security Rules pour autoriser leurs actions. Avec Nuxt, [configurez le module](/fr/nuxt/app-check.md).

## Installation %{#Installation}%

Enregistrez votre application web dans Firebase App Check et choisissez [reCAPTCHA Enterprise](https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider) ou [reCAPTCHA v3](https://firebase.google.com/docs/app-check/web/recaptcha-provider). Fournissez la **clé de site publique** du fournisseur choisi. Dans une application Vue 3 construite avec Vite, enregistrez le module client avant le montage.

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

Pour la v3, importez `ReCaptchaV3Provider` et utilisez-le avec votre clé de site v3. Dans les applications SSR, gardez les fournisseurs propres au navigateur dans le point d’entrée client.

Pour les lectures protégées en SSR, installez `firebase-admin` et configurez des identifiants serveur permettant de créer des jetons App Check. Uniquement dans le point d’entrée serveur, après avoir installé VueFire et avant de lire les données, passez l’application Vue de la requête et son application web Firebase avec `appId`.

<!-- stable -->
Si vous utilisez `vuefire/server` avec les versions **3.1.9 à 3.3.0** de VueFire, installez `consola` séparément.
<!-- end -->

<!-- next -->
À partir de **VueFire 3.4** (version à venir), `consola` sera installé automatiquement.
<!-- end -->

```js
import { ensureAdminApp, VueFireAppCheckServer } from 'vuefire/server'

VueFireAppCheckServer(app, ensureAdminApp(), firebaseApp)
```

## Vérifier les requêtes en local et en production %{#Verify-local-and-deployed-requests}%

En développement local, enregistrez le jeton de débogage généré dans **Firebase Console → App Check → Apps → Manage debug tokens**. Rechargez la page et essayez une lecture. Gardez les jetons de débogage privés. Consultez le [guide du fournisseur de débogage de Firebase](https://firebase.google.com/docs/app-check/web/debug-provider).

VueFire ignore les paramètres de débogage en production. Consultez les métriques App Check de votre domaine déployé avant d’activer l’application de la protection. Si des requêtes échouent, vérifiez le fournisseur, la clé de site, le domaine enregistré et l’ID de l’application Firebase.
