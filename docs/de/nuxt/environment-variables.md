---
description: Trenne öffentliche Firebase-Webeinstellungen von Server-Zugangsdaten und konfiguriere Umgebungsvariablen für Nuxt VueFire.
---

# Umgebungsvariablen %{#Environment-variables}%

Nuxt VueFire initialisiert die Firebase-Web-App mit öffentlichen Einstellungen und verwendet separate Servereinstellungen für das Admin SDK. Setze Variablen für das Deployment auf dem Host. Wenn du einen gebauten Server startest, liest Nuxt keine lokale `.env`-Datei.

## Öffentliche Einstellungen der Web-App %{#Public-web-app-settings}%

Deklariere die Felder, die Nuxt überschreiben soll. Die leeren Strings unten sind Platzhalter. Gib die passenden Werte an, bevor du die App startest.

```ts
export default defineNuxtConfig({
  modules: ['nuxt-vuefire'],
  vuefire: {
    config: {
      apiKey: '',
      authDomain: '',
      projectId: '',
      appId: '',
    },
  },
})
```

```dotenv
NUXT_PUBLIC_VUEFIRE_CONFIG_API_KEY=your-web-api-key
NUXT_PUBLIC_VUEFIRE_CONFIG_AUTH_DOMAIN=your-project.firebaseapp.com
NUXT_PUBLIC_VUEFIRE_CONFIG_PROJECT_ID=your-project
NUXT_PUBLIC_VUEFIRE_CONFIG_APP_ID=your-web-app-id
```

Nuxt stellt diese Werte über `useRuntimeConfig().public.vuefire.config` bereit. Bei einer generierten statischen Website gibst du sie zur Build-Zeit an und generierst die Website nach Änderungen neu. Sieh dir dazu die [Runtime Config von Nuxt](https://nuxt.com/docs/4.x/guide/going-further/runtime-config) an.

## Admin SDK %{#Admin-SDK}%

Für [SSR-Sitzungen](./auth.md#Session-Cookie) oder [App Check auf dem Server](./app-check.md#Server-rendering) entscheidet das Modul beim Setup, welche Plugins es einbindet. Gib zur Build-Zeit einen Pfad zu den Zugangsdaten an und mach die Zugangsdaten auf dem laufenden Server verfügbar, oder konfiguriere auf App Hosting die Rolle der Laufzeitumgebung. Eine Variable erst nach dem Build hinzuzufügen, kann ein fehlendes Plugin nicht nachrüsten.

- **Lokale Entwicklung** — Nutze bevorzugt die [Emulatoren](./emulators.md). Wenn du ein Dienstkonto brauchst, lass `GOOGLE_APPLICATION_CREDENTIALS` auf eine private Datei außerhalb deines Repositorys zeigen. Das Modul löst relative Pfade vom Stammverzeichnis des Nuxt-Projekts aus auf.
- **Firebase App Hosting** — Setze `vuefire.useRole: true` und lass `GOOGLE_APPLICATION_CREDENTIALS` ungesetzt, um die Application Default Credentials zu verwenden. Das Konto der Laufzeitumgebung braucht trotzdem die Berechtigungen für die Vorgänge, die du aktivierst.
- **Andere Hosts** — Verwende eine eingebundene Datei mit Zugangsdaten oder gib einzeiliges Dienstkonto-JSON als `GOOGLE_APPLICATION_CREDENTIALS` über den Secret Manager deines Hosts an. Inline-JSON hat Vorrang vor den Zugangsdaten der Plattform.

```dotenv
GOOGLE_APPLICATION_CREDENTIALS=/path/to/private/service-account.json
```

Lege Dienstkontodaten niemals in `NUXT_PUBLIC_*`, `vuefire.config` oder Client-Code ab. Halte lokale `.env`-Dateien und Dateien mit Zugangsdaten aus der Versionsverwaltung heraus.

## App Check %{#AppCheck}%

In der Entwicklung liefert `FIREBASE_APPCHECK_DEBUG_TOKEN` ein [registriertes Debug-Token](./app-check.md#Debug-Tokens), wenn `appCheck.debug` nicht gesetzt oder `true` ist. Verwende es nur in einer privaten Umgebung. Ein explizites `debug: false` deaktiviert diese Überschreibung. Produktions-Builds deaktivieren das Debugging.

## Hilfsmittel zum Debuggen %{#Debugging-utilities}%

Die [Emulator-Erkennung](./emulators.md) läuft in der Entwicklung standardmäßig. Setze für einen Test im Produktionsmodus `VUEFIRE_EMULATORS=true` vor dem Build. Kein anderer Wert aktiviert die Erkennung, und `vuefire.emulators: false` hat immer Vorrang.

Für Dienste, die der Hub meldet, können die folgenden Variablen die erkannten Adressen überschreiben. Verwende das Format `host:port` ohne URL-Schema.

| Dienst | Variable |
| --- | --- |
| Firestore | `FIRESTORE_EMULATOR_HOST` |
| Realtime Database | `FIREBASE_DATABASE_EMULATOR_HOST` |
| Authentifizierung | `FIREBASE_AUTH_EMULATOR_HOST` |
| Storage | `FIREBASE_STORAGE_EMULATOR_HOST` |
| Functions | `FIREBASE_FUNCTIONS_EMULATOR_HOST` |

Entferne Test-Überschreibungen, bevor du eine Live-App baust und deployst.
