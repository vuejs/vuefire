---
description: Starte die Emulatoren für Firestore und die Realtime Database mit einem Demoprojekt und verbinde eine Vue-3-App mit Vite.
---

# Firebase-Emulatoren mit Vue nutzen %{#Use-Firebase-emulators-with-Vue}%

Führe Firestore und die Realtime Database lokal mit einem Demoprojekt aus. Dieses Rezept verwendet Vue 3 und Vite. Für Nuxt folgst du der [automatischen Emulator-Erkennung](/de/nuxt/emulators.md).

## Ein lokales Projekt starten %{#Start-a-local-project}%

Installiere die [Firebase CLI und die Voraussetzungen für die Emulatoren](https://firebase.google.com/docs/emulator-suite/install_and_configure). Führe in einem Testverzeichnis `firebase init emulators` aus und wähle Firestore, Realtime Database und die Emulator UI. Konfiguriere Testregeln, mit denen dein Testbenutzer auf die Pfade zugreifen kann, die du ausprobierst. Verwende in der CLI und in deiner Vue-App dieselbe Demo-Projekt-ID.

```sh
firebase emulators:start --project demo-vuefire --only firestore,database
```

## Das SDK verbinden %{#Connect-the-SDK}%

Verwende diese Datei anstelle von `src/firebase.js` aus [Erste Schritte](/de/guide/getting-started.md#Setup). Sie richtet sich nur an das Demoprojekt. Passe die Ports an die an, die die CLI ausgibt. Verbinde jeden Emulator einmal vor der ersten Datenbankoperation.

```js
import { initializeApp } from 'firebase/app'
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore'
import { connectDatabaseEmulator, getDatabase } from 'firebase/database'

export const firebaseApp = initializeApp({
  projectId: 'demo-vuefire',
  databaseURL: 'https://demo-vuefire-default-rtdb.firebaseio.com',
})

connectFirestoreEmulator(getFirestore(firebaseApp), '127.0.0.1', 8080)
connectDatabaseEmulator(getDatabase(firebaseApp), '127.0.0.1', 9000)
```

Wenn du dieses Rezept in eine bestehende App einbaust, halte die Emulator-Verbindungen in einem Einstiegspunkt, der nur in der Entwicklung verwendet wird. Deploye lokale Testregeln niemals mit deinem Produktionsprojekt.

## Die Verbindung prüfen %{#Check-the-connection}%

Starte Vue in einem zweiten Terminal mit `npm run dev`. Öffne das [Schreibbeispiel](/de/guide/writing-data.md) in zwei Tabs. Füge in einem Tab ein Todo hinzu und beobachte, wie es im anderen erscheint. Prüfe in der Emulator UI, ob der Datensatz in der erwarteten Datenbank liegt. Läuft der Browser auf einem anderen Gerät, zeigt dessen Loopback-Adresse auf dieses Gerät.
