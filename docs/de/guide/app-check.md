---
description: Konfiguriere Firebase App Check für eine Vue-App mit VueFire und teste verifizierte Anfragen während der lokalen Entwicklung.
---

# Firebase App Check %{#Firebase-App-Check}%

[App Check](https://firebase.google.com/docs/app-check) hilft Firebase, Anfragen von deiner App zu verifizieren. Verwende Authentication, um Benutzer zu identifizieren, und Security Rules, um ihre Aktionen zu autorisieren. In Nuxt [konfigurierst du das Modul](/de/nuxt/app-check.md).

## Installation %{#Installation}%

Registriere deine Web-App in Firebase App Check und wähle [reCAPTCHA Enterprise](https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider) oder [reCAPTCHA v3](https://firebase.google.com/docs/app-check/web/recaptcha-provider). Gib den **öffentlichen Websiteschlüssel** für den gewählten Anbieter an. In einer Vue-3-App, die mit Vite gebaut wird, registrierst du das Client-Modul vor dem Einhängen.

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

Für v3 importierst du `ReCaptchaV3Provider` und verwendest ihn mit deinem v3-Websiteschlüssel. Behalte browserspezifische Anbieter in SSR-Anwendungen im Client-Einstiegspunkt.

Installiere für geschützte SSR-Lesezugriffe `firebase-admin` und richte Server-Zugangsdaten ein, mit denen du App Check-Tokens erstellen kannst. Übergib nur im Server-Einstiegspunkt nach der Installation von VueFire und vor dem ersten Lesen die Vue-App des Requests und die Firebase-Web-App mit `appId`.

<!-- stable -->
Wenn du `vuefire/server` mit **VueFire 3.1.9 bis 3.3.0** verwendest, installiere `consola` separat.
<!-- end -->

<!-- next -->
Ab **VueFire 3.4** (noch nicht veröffentlicht) wird `consola` automatisch installiert.
<!-- end -->

```js
import { ensureAdminApp, VueFireAppCheckServer } from 'vuefire/server'

VueFireAppCheckServer(app, ensureAdminApp(), firebaseApp)
```

## Lokale und deployte Anfragen prüfen %{#Verify-local-and-deployed-requests}%

Registriere in der lokalen Entwicklung das generierte Debug-Token unter **Firebase Console → App Check → Apps → Manage debug tokens**. Lade die Seite neu und versuche einen Lesevorgang. Halte Debug-Tokens geheim. Sieh dir dazu den [Leitfaden von Firebase zum Debug-Anbieter](https://firebase.google.com/docs/app-check/web/debug-provider) an.

VueFire ignoriert Debug-Einstellungen in Produktion. Prüfe die App-Check-Metriken für deine deployte Domain, bevor du den Schutz erzwingst. Wenn Anfragen fehlschlagen, überprüfe Anbieter, Websiteschlüssel, registrierte Domain und Firebase-App-ID.
