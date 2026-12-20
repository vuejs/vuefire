---
description: Aktualisiere von VueFire 3.2 auf 3.3 und prüfe Request-Zustand, benannte Firebase-Apps und Berechtigungsfehler in bestehenden Bindungen.
---

# Upgrade auf VueFire 3.3 %{#Upgrade-to-VueFire-3-3}%

<!-- next -->
Um [VueFire 3.4 (unveröffentlicht)](./getting-started.md#Installation) zu testen, folge der Installationsanleitung anstelle des Befehls für die stabile Version weiter unten.
<!-- end -->

Für eine Vue-App mit VueFire 3.2 installierst du das stabile Release und prüfst das unten beschriebene Verhalten. Firebase JS SDK 13 wird jetzt unterstützt. Wenn du bereits eine unterstützte Firebase-Version verwendest, kannst du VueFire separat aktualisieren.

```sh
npm install vuefire@3.3.0
```

Für Nuxt [aktualisierst du beide Pakete gemeinsam](/de/nuxt/upgrading.md). Du kommst von VueFire 2? Beginne mit dem [Migrationsleitfaden](/de/cookbook/migration-v2-v3.md).

## Serverseitiges Rendering prüfen %{#Check-server-rendering}%

Das Setup einer Komponente und `app.runWithContext()` stellen bereits eine Vue-App bereit. Außerhalb dieses Kontexts übergibst du die Vue-App des aktuellen Requests explizit. Das ist wichtig, wenn sich mehr als eine Vue-App eine Firebase-App teilen.

```ts
import { usePendingPromises, useSSRInitialState } from 'vuefire'

// Vor dem Rendern des Requests
const state = useSSRInitialState(undefined, firebaseApp, app)

// Nach dem Registrieren von Bindungen außerhalb von Komponenten
await usePendingPromises(firebaseApp, app)
```

Für serverseitige Auth-Helfer außerhalb eines Vue-Kontexts verwendest du `useCurrentUser(undefined, app)` oder `await getCurrentUser(undefined, app)`. Sieh dir dazu die [Request-Isolation](./ssr.md#Request-isolation-in-VueFire-3-3) an.

Rufe unter Vue 2.7 mit SSR oder benannten Firebase-Apps `VueFire(app, { firebaseApp })` für jede Root-App auf. Sieh dir dazu die [Einrichtung für Vue 2](./getting-started.md#Vue-2) an.

## Änderungen in deinen Komponenten prüfen %{#Check-changes-in-your-components}%

- **Lesezugriff** — Bei verweigertem Zugriff werden Firestore-Sammlungen und `useDatabaseList()` auf `[]` zurückgesetzt. In VueFire 3.3.0 können über die Options API gebundene Realtime-Database-Listen stattdessen `null` werden. Dokumente, Objekte, Storage-URLs und Metadaten werden zu `null`. [Behandle Lesefehler](/de/cookbook/loading-state.md), bevor du einen leeren Zustand anzeigst.
- **Benannte Firebase-Apps** — Übergibst du `useFirebaseApp`, `useFirestore`, `useDatabase` oder `useFirebaseStorage` einen Namen, wird genau diese App ausgewählt, auch in Komponenten. Ein fehlender Name wirft einen Fehler. Lass das Argument weg, um die installierte App zu verwenden.
- **Firestore-Converter** — VueFire erhält verschachtelte Klasseninstanzen und durchläuft keine Referenzen darin. Gib einfache Objekte für Felder zurück, die Referenzen enthalten, denen VueFire folgen soll.
- **App Check** — Produktions-Builds ignorieren die Option `debug`. Überprüfe den deployten Anbieter, bevor du App Check erzwingst.

<!-- next -->
**In VueFire 3.4 (noch nicht veröffentlicht)** werden bei verweigertem Zugriff auch über die Options API gebundene Realtime-Database-Listen auf `[]` zurückgesetzt.
<!-- end -->

## Zugangsdaten auf dem Server prüfen %{#Check-server-credentials}%

Diese Änderungen betreffen `vuefire/server`, das auf deinem Server läuft.

- **Widerruf von Sitzungen** — `decodeSessionCookie()` prüft standardmäßig, ob eine Sitzung widerrufen wurde. Dafür braucht es die Berechtigung, Benutzer aus Firebase Auth zu lesen, und für jede gültige Sitzung kommt eine Anfrage hinzu. Übergib `false` als drittes Argument, um die Prüfung zu überspringen; widerrufene Sitzungen bleiben dann bis zu ihrem Ablauf gültig.
- **Reihenfolge der Zugangsdaten** — `ensureAdminApp()` prüft zuerst `GOOGLE_APPLICATION_CREDENTIALS`, auch bei einem Dateipfad. Nur wenn diese Variable nicht gesetzt ist, hat `FIREBASE_PRIVATE_KEY` Vorrang vor dem Firebase-Dienstkonto der Plattform. Entferne beide Variablen, um die Zugangsdaten der Plattform zu verwenden.
- **Fehlermeldungen** — Fehler, die beim Initialisieren des Admin SDK oder beim Erstellen eines App-Check-Tokens geworfen werden, enthalten nicht mehr die ursprüngliche Meldung und den Code des SDK. Prüfe stattdessen deine Server-Logs und deine Konfiguration, statt auf diese Meldungen abzugleichen.

Alle Änderungen findest du in den [Versionshinweisen zu 3.3.0](https://github.com/vuejs/vuefire/blob/v3.3.0/CHANGELOG.md).
