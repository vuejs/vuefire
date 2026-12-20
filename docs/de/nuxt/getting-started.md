---
description: Installiere nuxt-vuefire, konfiguriere Firebase und rendere eine live aktualisierte Todo-Liste aus Firestore oder der Realtime Database in einer Nuxt-Seite.
---

# Erste Schritte mit Nuxt %{#Getting-Started-with-Nuxt}%

Das Nuxt-Modul initialisiert Firebase, registriert VueFire und importiert die Composables von VueFire automatisch. Wenn du Vue ohne Nuxt verwendest, folge der [Einrichtungsanleitung für Vue](/de/guide/getting-started.md).

Neu bei Firebase? [Probier die Emulatoren](./emulators.md) mit einem Demoprojekt aus. Du aktualisierst eine bestehende App? Folge der [Upgrade-Checkliste für 1.2](./upgrading.md).

## Installation %{#Installation}%

Verwende **Nuxt 3.6.2 oder neuer** (einschliesslich Nuxt 4).

<!-- stable -->
Das veröffentlichte `nuxt-vuefire@1.2.0` gibt Nuxt 3.1.0 als Mindestversion an. Prüfe daher deine Nuxt-Version direkt.
<!-- end -->

Installiere **Node.js 22 oder neuer** und prüfe auch die Node.js-Anforderungen deiner Nuxt-Version.

Unterschreitet deine Nuxt-Version die vom installierten Modul angegebene Mindestversion, deaktiviert Nuxt VueFire und meldet „Module `vuefire` is disabled“. Ein expliziter Import wie `import { useCurrentUser } from '#imports'` kann dann den Build verhindern.

<!-- stable -->
Installiere das Modul zusammen mit VueFire und dem Firebase JS SDK in deinem Nuxt-Projekt.

::: code-group Paketmanager

```sh [pnpm]
pnpm add firebase vuefire nuxt-vuefire
```

```sh [yarn]
yarn add firebase vuefire nuxt-vuefire
```

```sh [npm]
npm install firebase vuefire nuxt-vuefire
```

:::
<!-- end -->

<!-- next -->
Für **Nuxt VueFire 1.3 (noch nicht veröffentlicht)** [erstelle zuerst das VueFire-Archiv](../guide/getting-started.md#Installation). Baue dann im selben Repository das Nuxt-Modul.

```sh
pnpm -C packages/nuxt run build
pnpm -C packages/nuxt pack
```

Ersetze in deinem Nuxt-Projekt beide Beispielpfade durch die Pfade zu den erstellten Archiven.

```sh
npm install firebase ./vuefire.tgz ./nuxt-vuefire.tgz
```
<!-- end -->

Für [serverseitiges Rendering](./ssr.md) (standardmäßig aktiviert) installierst du außerdem das Admin SDK und seine Peer-Dependencies. Überspringe diesen Schritt, wenn du `ssr: false` setzt.

::: code-group Paketmanager

```sh [pnpm]
pnpm install firebase-admin firebase-functions @firebase/app-types
```

```sh [yarn]
yarn add firebase-admin firebase-functions @firebase/app-types
```

```sh [npm]
npm install firebase-admin firebase-functions @firebase/app-types
```

:::

Nuxt VueFire setzt VueFire 3.3 oder neuer voraus. Es unterstützt `firebase` `^9.0.0 || ^10.0.0 || ^11.1.0 || ^12.0.0 || ^13.0.0` und `firebase-admin` `^11.3.0 || ^12.2.0 || ^13.0.1 || ^14.0.0`.

## Konfiguration %{#Configuration}%

[Registriere eine Web-App in Firebase](https://firebase.google.com/docs/web/setup#register-app). Füge `nuxt-vuefire` zu `modules` in `nuxt.config.ts` hinzu und ersetze die Beispielwerte in `vuefire.config` durch die Konfiguration deiner Web-App. Halte Zugangsdaten für das Admin SDK aus dieser öffentlichen Konfiguration heraus.

```ts
export default defineNuxtConfig({
  modules: ['nuxt-vuefire'],
  vuefire: {
    config: {
      apiKey: '...',
      authDomain: '...',
      projectId: '...',
      appId: '...',
    },
  },
})
```

### Auf eine Firestore-Collection hören %{#Listen-to-a-Firestore-collection}%

[Erstelle eine Firestore-Datenbank](https://firebase.google.com/docs/firestore/quickstart) und füge der Collection `todos` ein Dokument hinzu. Setze sein Feld `text` auf den String `Buy milk`. Stelle sicher, dass deine App die Collection lesen darf.

Ersetze in einer neuen Nuxt-App den Willkommensbildschirm in `app/app.vue` (`app.vue` in Nuxt 3) durch diese Komponente.

<!--@include: ../../../README.md#firestore-todos-->

Führe `npm run dev` aus und öffne die App. Ändere **Buy milk** in der Firebase-Konsole in **Buy oat milk**. Die Liste sollte sich aktualisieren, ohne dass du die Seite neu lädst.

### Stattdessen die Realtime Database verwenden %{#Use-Realtime-Database-instead}%

Füge `databaseURL` zu `vuefire.config` hinzu und folge dem [Beispiel für die Realtime Database](./realtime-data.md#Read-a-Realtime-Database-list). Du kannst beide Datenbanken in derselben App verwenden.

## Serverfunktionen %{#Server-features}%

### Das Admin SDK konfigurieren %{#Configuring-the-Admin-SDK}%

Damit der Server Benutzer beim SSR erkennt, konfiguriere Zugangsdaten für das Admin SDK oder starte die [Emulatoren](./emulators.md).

<!-- stable -->
Bei `nuxt-vuefire@1.2.0` brauchst du Zugangsdaten oder Emulatoren, sobald SSR und `auth` zugleich aktiv sind.
<!-- end -->

<!-- next -->
In `nuxt-vuefire` 1.3 (noch nicht veröffentlicht) rendert der Server ohne beides anonym und die Anmeldung funktioniert im Browser.
<!-- end -->

Setze auf Firebase App Hosting
`vuefire.useRole` auf `true`, um die Server-Plugins mit dem Dienstkonto der Laufzeitumgebung
zu aktivieren. Lass `GOOGLE_APPLICATION_CREDENTIALS` ungesetzt, um die Application Default
Credentials zu verwenden. Diese Option erteilt dem Konto keine Berechtigungen.

```ts
export default defineNuxtConfig({
  vuefire: {
    useRole: true,
    auth: { enabled: true, sessionCookie: true },
    // Behalte hier deine Firebase-Konfiguration.
  },
})
```

Für die lokale Entwicklung [startest du die Emulatoren](./emulators.md) oder [gibst Zugangsdaten für den Server an](./environment-variables.md#Admin-SDK). Halte Zugangsdaten aus der öffentlichen Konfiguration der Web-App heraus.

### Weitere Konfiguration %{#Additional-configuration}%

Aktiviere [Auth](./auth.md), um Anmeldungen zu verfolgen, und [App Check](./app-check.md), um Anfragen zu bestätigen. Die [Konfigurationsreferenz](./configuration.md) erklärt, welche Einstellungen im Browser gelten und welche einen Server erfordern.

## Auto-Imports %{#Auto-imports}%

Nuxt importiert `useFirestore()` und `useCollection()` automatisch, daher kannst du im Beispiel oben den Import aus `vuefire` weglassen. Behalte den Import von `collection` aus `firebase/firestore`.

Sieh dir [alle Auto-Imports](./configuration.md#Auto-imports) an, einschließlich der Benutzer-Helfer von Nuxt, die den Request berücksichtigen.

## Nächste Schritte %{#Next-steps}%

- [Todos filtern und hinzufügen](./realtime-data.md) oder [eine Datei hochladen](./storage.md).
- [Eine Kontoseite schützen](./auth.md#Protect-a-route) und [sie auf dem Server rendern](./ssr.md).
- [Ein Deployment vorbereiten](./deployment.md) und [Umgebungsvariablen prüfen](./environment-variables.md).

Ein vollständiges Beispiel findest du im [Starter für den Spark-Tarif](https://github.com/posva/nuxt--vuefire-example-spark-plan) oder im [Starter für den Blaze-Tarif](https://github.com/posva/nuxt--vuefire-example-blaze-plan).
