---
description: Konfiguriere das Nuxt-VueFire-Modul in nuxt.config.ts und wähle aus, welche Firebase-Funktionen du in deiner App aktivierst.
---

# Modulkonfiguration %{#Module-configuration}%

Registriere `nuxt-vuefire` einmal in `nuxt.config.ts`. Lege die Einstellungen deiner Firebase-Web-App unter `vuefire.config` ab und die gewünschten Funktionen daneben. Wenn du ein neues Projekt beginnst, [installiere zuerst die Pakete](./getting-started.md#Installation).

```ts
export default defineNuxtConfig({
  modules: ['nuxt-vuefire'],
  vuefire: {
    config: {
      apiKey: '...',
      authDomain: '...',
      projectId: '...',
      appId: '...',
      databaseURL: '...',
      storageBucket: '...',
    },
    auth: true,
  },
})
```

Kopiere die Werte aus deiner Firebase-Web-App. Lass `databaseURL` und `storageBucket` weg, wenn du diese Dienste nicht nutzt. Das Modul macht `config` im Browser verfügbar. Behalte die Zugangsdaten von Dienstkonten auf dem Server.

## Die benötigten Funktionen wählen %{#Choose-the-features-you-need}%

| Option | Wann du sie verwendest |
| --- | --- |
| `config` | Pflicht. Das Modul übergibt dieses Objekt an `initializeApp()`. |
| `auth` | Aktiviere die [Authentifizierung](./auth.md) mit `true` (Standard `false`). Für SSR mit angemeldeten Benutzern brauchst du Admin-Zugangsdaten oder Emulatoren. |
| `auth.sessionCookie` | Aktiviert [SSR für angemeldete Benutzer](./auth.md#Session-Cookie) über ein Objekt mit Auth-Optionen. Standardmässig deaktiviert. |
| `appCheck` | Lege einen [Anbieter und Websiteschlüssel](./app-check.md) fest, um App Check zu initialisieren. |
| `emulators` | [Erkennt laufende Emulatoren](./emulators.md) in der Entwicklung. Setze sie auf `false`, um das abzuschalten. |
| `useRole` | Aktiviert Server-Plugins mit einem [Dienstkonto der Laufzeitumgebung](./environment-variables.md#Admin-SDK). Standardwert ist `false`. |
| `admin.options` | Übergibt reine Server-Initialisierungsoptionen wie `projectId` an das Admin SDK. Zugangsdaten konfigurierst du separat. |

Die vollständigen Signaturen findest du in den [Typen der Moduloptionen](/api/nuxt-vuefire/interfaces/VueFireNuxtModuleOptions.md). Starte Nuxt neu, nachdem du Moduloptionen geändert hast.

### Firestore-Datenbank auswählen %{#Choose-a-Firestore-database}%

In Nuxt VueFire 1.3 gibt `useFirestore()` die Datenbank `(default)` zurück. Für eine benannte Datenbank benötigst du `firebase@9.23.0` oder höher. Importiere `getFirestore` aus `firebase/firestore` und rufe `getFirestore(useFirebaseApp(), 'archive')` auf. Wenn du den Emulator verwendest, verbinde diese Instanz vor dem ersten Lese- oder Schreibzugriff.

<!-- next -->
Auf `main` (noch nicht veröffentlicht, für Nuxt VueFire 1.4 und VueFire 3.5 geplant) kannst du in `nuxt.config.ts` mit `vuefire.firestore.databaseId` die Datenbank `archive` für Server und Browser festlegen.

```ts
export default defineNuxtConfig({
  modules: ['nuxt-vuefire'],
  vuefire: {
    config: { apiKey: '...', projectId: '...', appId: '...' },
    firestore: { databaseId: 'archive' },
  },
})
```

Im Setup einer Komponente gibt `useFirestore()` jetzt `archive` zurück. Das gilt für den automatischen Import durch Nuxt und den direkten Import aus `vuefire`. Mit `databaseId` überschreibst du die Einstellung für einen Aufruf.

```ts
const archive = useFirestore()
const reports = useFirestore({ databaseId: 'reports' })
const primary = useFirestore({ databaseId: '(default)' })
```

Die Einstellung gilt nur für die Firebase-App, die Nuxt VueFire initialisiert. `useFirestore('shop')` wählt weiterhin die App `shop` aus. Direkte Aufrufe des Firebase SDK behalten ihre Standardwerte.

Im serverseitigen `app:rendered`-Hook enthält `state.f` die Schlüssel aus `archive` und `(default)`. Bei gleichen Schlüsseln liest du den Wert aus `archive`. `delete state.f.profile` entfernt den Schlüssel aus beiden SSR-Caches.

Wenn beide Caches `profile` enthalten, ändert `delete state.f.profile.secret` nur das Objekt aus `archive`. Entferne verschachtelte Felder in jedem betroffenen Cache unter `state.databases`. Die Serveransicht `state.f` unterstützt weder `Object.defineProperty` noch `Object.freeze`.

Mit `delete state.f` auf dem registrierten Store entfernst du alle Firestore-Caches von VueFire aus `payload.vuefire`, auch den von `reports`. Kopien, die deine Anwendung etwa in `useState` speichert, musst du separat filtern. Das Löschen von `f` auf einer einfachen Kopie reicht dafür nicht aus. Wenn du den Store ersetzt, registriere ihn zuerst mit `nuxtApp.payload.vuefire = useSSRInitialState(replacement, firebaseApp, nuxtApp.vueApp)` und lösche dann `nuxtApp.payload.vuefire.f`.

Um nur eine Datenbank zu filtern, bearbeite ihren Cache in `state.databases`. Dieses Server-Plugin entfernt einen Schlüssel aus allen Caches.

```js
export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.hook('app:rendered', () => {
    const state = nuxtApp.payload.vuefire
    const caches = state.databases ? Object.values(state.databases) : [state.f]
    for (const cache of caches) delete cache.profile
  })
})
```

Wenn du `databaseId` konfigurierst und den [Firestore-Emulator](./emulators.md) aktivierst, verbindet Nuxt `(default)` beim Start. Jede benannte Datenbank, auch `archive`, verbindet Nuxt erst, wenn du sie zum ersten Mal mit `useFirestore()` auswählst. Verwendest du zuerst `getFirestore(app, 'archive')`, rufe vor dem ersten Lese- oder Schreibzugriff `connectFirestoreEmulator()` für diese Instanz auf. Verbinde andere Firebase-Apps manuell.
<!-- end -->

### Firestore im Nuxt-Payload %{#Firestore-payloads}%

**Ab `nuxt-vuefire` 1.3** kannst du in einer reinen Auth-App unter `vuefire` die Option `firestorePayload: false` setzen. So ziehen die Firestore-Payload-Handler Firestore nicht mehr ins Client-Bundle.

Behalte den Standardwert (`true`) bei, wenn dein Nuxt-Payload Firestore-Werte wie `Timestamp`, `GeoPoint` oder `Bytes` enthalten kann, auch wenn sie nur auf dem Server entstehen. Nicht aufzählbare Dokument-IDs bleiben in beiden Fällen erhalten. Andere Importe können Firestore weiterhin ins Bundle aufnehmen.

## Auto-Imports %{#Auto-imports}%

In einer Nuxt-App mit aktivierten Auto-Imports verwendest du diese Funktionen direkt im Setup einer Komponente. Firebase-SDK-Funktionen wie `collection`, `doc` und `signOut` importierst du aus ihren Firebase-Paketen.

| Dienst | Verfügbare Funktionen |
| --- | --- |
| Firebase-App | `useFirebaseApp()` |
| Firestore | `useFirestore()`, `useCollection()`, `useDocument()`, `useCollectionMap()` (noch nicht veröffentlicht, für Nuxt VueFire 1.4 und VueFire 3.5 geplant) |
| Realtime Database | `useDatabase()`, `useDatabaseList()`, `useDatabaseObject()` |
| Cloud Storage | `useFirebaseStorage()`, `useStorageFile()`, `useStorageFileUrl()`, `useStorageFileMetadata()` |
| Authentifizierung, wenn aktiviert | `useFirebaseAuth()`, `useCurrentUser()`, `getCurrentUser()` |

<!-- next -->

Auf `main` (noch nicht veröffentlicht, für VueFire 3.5 geplant) ist auch `useStorageList()` verfügbar.

<!-- end -->

Für explizite Imports verwendest du `#imports` für die Nuxt-Wrapper. Die Benutzer-Helfer nutzen die aktuelle Nuxt-App, um beim SSR den richtigen Request zu finden.

```vue
<script setup>
import { useFirebaseApp } from '#imports'

const projectId = useFirebaseApp().options.projectId
</script>

<template>
  <p>Connected to {{ projectId }}</p>
</template>
```

## Einen weiteren Firebase-Dienst hinzufügen %{#Add-another-Firebase-service}%

Verwende die initialisierte App, die `useFirebaseApp()` zurückgibt. Für reine Browser-SDKs erstellst du ein [Client-Plugin für Analytics](/de/guide/other-firebase-services.md#Nuxt). Ein zweiter Aufruf von `initializeApp()` oder `app.use(VueFire)` ist nicht nötig.
