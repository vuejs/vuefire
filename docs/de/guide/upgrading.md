---
description: Aktualisiere von VueFire 3.3 auf 3.4 und prüfe Request-Zustand, benannte Firebase-Apps und Berechtigungsfehler in bestehenden Bindungen.
---

# Upgrade auf VueFire 3.4 %{#Upgrade-to-VueFire-3-3}%

Installiere VueFire 3.4 in deiner Vue-App. Wenn du bereits ein unterstütztes Firebase SDK verwendest, kannst du es behalten.

```sh
npm install vuefire@3.4.0
```

Für Nuxt [aktualisierst du beide Pakete gemeinsam](/de/nuxt/upgrading.md). Du kommst von VueFire 2? Beginne mit dem [Migrationsleitfaden](/de/cookbook/migration-v2-v3.md).

- Wenn du die [Options API](./getting-started.md#Options-API) mit Vue 2.7 oder 3.2 nutzt, aktualisiere für Datenbankbindungen auf VueFire 3.4.
- Verweigert Firestore den Zugriff, wartet VueFire auf dem Client beim [erneuten Binden desselben Dokuments oder derselben Abfrage](./realtime-data.md#Subscription-state) in derselben Firestore-Instanz auf die Bestätigung des Servers. Teste die Lade- und Fehleranzeige offline.
- In VueFire 3.4 werden über die Options API gebundene Realtime-Database-Listen bei verweigertem Zugriff auf `[]` statt auf `null` zurückgesetzt.
- Wenn du Vite nutzt und Firestore-Daten mit `devalue` serialisierst, kannst du [`VueFireVite()`](./ssr.md#Smaller-Firestore-client-bundles) hinzufügen, um ungenutzte Firestore-Exporte aus dem Client-Build für die Produktion zu entfernen.
- Lösche hochgeladene Dateien mit [`deleteObject()`](./storage.md#Deleting-a-file) auf der jeweiligen Bindung.

Wenn du von VueFire 3.2 aktualisierst, prüfe auch die folgenden Änderungen.

## Serverseitiges Rendering prüfen %{#Check-server-rendering}%

Das Setup einer Komponente und `app.runWithContext()` stellen bereits eine Vue-App bereit. Ausserhalb dieses Kontexts übergibst du die Vue-App des aktuellen Requests explizit. Das ist wichtig, wenn sich mehr als eine Vue-App eine Firebase-App teilen.

```ts
import { usePendingPromises, useSSRInitialState } from 'vuefire'

// Vor dem Rendern des Requests
const state = useSSRInitialState(undefined, firebaseApp, app)

// Nach dem Registrieren von Bindungen ausserhalb von Komponenten
await usePendingPromises(firebaseApp, app)
```

Für serverseitige Auth-Helfer ausserhalb eines Vue-Kontexts verwendest du `useCurrentUser(undefined, app)` oder `await getCurrentUser(undefined, app)`. Sieh dir dazu die [Request-Isolation](./ssr.md#Request-isolation-in-VueFire-3-3) an.

Rufe unter Vue 2.7 mit SSR oder benannten Firebase-Apps `VueFire(app, { firebaseApp })` für jede Root-App auf. Sieh dir dazu die [Einrichtung für Vue 2](./getting-started.md#Vue-2) an.

## Änderungen in deinen Komponenten prüfen %{#Check-changes-in-your-components}%

- **Lesezugriff** — Bei verweigertem Zugriff werden Firestore-Sammlungen und `useDatabaseList()` auf `[]` zurückgesetzt. Dokumente, Objekte, Storage-URLs und Metadaten werden zu `null`. [Behandle Lesefehler](/de/cookbook/loading-state.md), bevor du einen leeren Zustand anzeigst.
- **Benannte Firebase-Apps** — Übergibst du `useFirebaseApp`, `useFirestore`, `useDatabase` oder `useFirebaseStorage` einen Namen, wird genau diese App ausgewählt, auch in Komponenten. Ein fehlender Name wirft einen Fehler. Lass das Argument weg, um die installierte App zu verwenden.
- **Firestore-Converter** — VueFire erhält verschachtelte Klasseninstanzen und durchläuft keine Referenzen darin. Gib einfache Objekte für Felder zurück, die Referenzen enthalten, denen VueFire folgen soll.
- **App Check** — Produktions-Builds ignorieren die Option `debug`. Überprüfe den deployten Anbieter, bevor du App Check erzwingst.

## Zugangsdaten auf dem Server prüfen %{#Check-server-credentials}%

Diese Änderungen betreffen `vuefire/server`, das auf deinem Server läuft.

- **Widerruf von Sitzungen** — `decodeSessionCookie()` prüft standardmässig, ob eine Sitzung widerrufen wurde. Dafür braucht es die Berechtigung, Benutzer aus Firebase Auth zu lesen, und für jede gültige Sitzung kommt eine Anfrage hinzu. Übergib `false` als drittes Argument, um die Prüfung zu überspringen; widerrufene Sitzungen bleiben dann bis zu ihrem Ablauf gültig.
- **Reihenfolge der Zugangsdaten** — `ensureAdminApp()` prüft zuerst `GOOGLE_APPLICATION_CREDENTIALS`, auch bei einem Dateipfad. Nur wenn diese Variable nicht gesetzt ist, hat `FIREBASE_PRIVATE_KEY` Vorrang vor dem Firebase-Dienstkonto der Plattform. Entferne beide Variablen, um die Zugangsdaten der Plattform zu verwenden.
- **Fehlermeldungen** — Fehler, die beim Initialisieren des Admin SDK oder beim Erstellen eines App-Check-Tokens geworfen werden, enthalten nicht mehr die ursprüngliche Meldung und den Code des SDK. Prüfe stattdessen deine Server-Logs und deine Konfiguration, statt auf diese Meldungen abzugleichen.

Alle Änderungen findest du in den [Versionshinweisen zu 3.4.0](https://github.com/vuejs/vuefire/blob/v3.4.0/CHANGELOG.md).
