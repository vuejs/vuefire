---
description: Richte Firebase App Check in Nuxt VueFire ein, wähle einen reCAPTCHA-Anbieter und teste die Integration lokal.
---

# App Check in Nuxt %{#App-Check-in-Nuxt}%

[Firebase App Check](https://firebase.google.com/docs/app-check) hilft Firebase-Diensten, Anfragen von deiner App zu erkennen. Verwende es zusammen mit Authentication und Security Rules. Ein gültiges App-Check-Token identifiziert nicht den angemeldeten Benutzer.

## Den Anbieter konfigurieren %{#Configure-the-provider}%

Registriere deine Web-App in der Firebase-Konsole und konfiguriere [reCAPTCHA Enterprise](https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider) oder [reCAPTCHA v3](https://firebase.google.com/docs/app-check/web/recaptcha-provider). Kopiere den öffentlichen Websiteschlüssel dieses Anbieters in deine bestehende Nuxt-Konfiguration.

```ts
export default defineNuxtConfig({
  vuefire: {
    // Behalte die Konfiguration deiner Firebase-Web-App, einschließlich appId.
    appCheck: {
      provider: 'ReCaptchaEnterprise',
      key: 'your-public-site-key',
      isTokenAutoRefreshEnabled: true,
    },
  },
})
```

Für reCAPTCHA v3 verwendest du `provider: 'ReCaptchaV3'` und den passenden Websiteschlüssel. Das Modul initialisiert App Check für dich. Halte geheime Schlüssel aus `vuefire.appCheck` heraus, denn Nuxt macht diese Einstellungen im Browser sichtbar.

## Serverseitiges Rendering %{#Server-rendering}%

Das Server-Plugin braucht das [Admin SDK](./environment-variables.md#Admin-SDK) und `vuefire.config.appId`. Prüfe, ob das Konto Tokens signieren kann. Kontrolliere Anfragen sowohl beim ersten Rendern auf dem Server als auch bei der anschließenden Navigation im Browser, bevor du die Durchsetzung in Firebase aktivierst.

## Debug-Tokens %{#Debug-Tokens}%

Für die lokale Entwicklung setzt du `debug: true` innerhalb von `appCheck`. Öffne die Browserkonsole und registriere das generierte Token in Firebase unter **App Check → Apps → Manage debug tokens**. Lade deine App neu und versuche den Lesevorgang erneut.

Du kannst in einer privaten Entwicklungsumgebung auch [`FIREBASE_APPCHECK_DEBUG_TOKEN`](./environment-variables.md#AppCheck) angeben. Debug-Zugangsdaten gelangen in den Entwicklungsbrowser. Halte Tokens und Debug-Builds privat und widerrufe alle Tokens, die offengelegt wurden. Sieh dir dazu den [Leitfaden von Firebase zum Debug-Anbieter](https://firebase.google.com/docs/app-check/web/debug-provider) an.

Produktions-Builds deaktivieren das Debugging, selbst wenn ein Debug-Token gesetzt ist. Mit Emulatoren und ohne explizite Admin-Zugangsdaten deaktiviert das Modul App Check. Ein erfolgreicher Lesevorgang im Emulator allein kann die Durchsetzung also nicht bestätigen.

Für eine Vue-App ohne Nuxt folgst du der [Einrichtung des Vue-Plugins](/de/guide/app-check.md).
