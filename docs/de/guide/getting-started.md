---
description: Installiere VueFire in einer Vue-App, registriere Firebase und zeige eine live aktualisierte Todo-Liste aus Firestore oder der Realtime Database an.
---

# Erste Schritte mit Vue %{#Getting-Started-with-Vue}%

Dieser Leitfaden verbindet eine Vue-App mit Firebase und zeigt eine Liste von Todos an. **Du nutzt Nuxt?** Folge stattdessen der [Einrichtungsanleitung für Nuxt](/de/nuxt/getting-started.md). Das Nuxt-Modul registriert VueFire für dich.

Wenn du die Beispiele ohne echtes Firebase-Projekt ausprobieren möchtest, [starte die lokalen Emulatoren](/de/cookbook/prototyping.md).

## Installation %{#Installation}%

Installiere VueFire und das modulare Firebase JS SDK in deinem Vue-Projekt. VueFire unterstützt Vue 2.7 und Vue 3.2+ mit Firebase 9–13.

<!-- stable -->
::: code-group Paketmanager

```sh [pnpm]
pnpm i vuefire firebase
```

```sh [yarn]
yarn add vuefire firebase
```

```sh [npm]
npm i vuefire firebase
```

:::
<!-- end -->

<!-- next -->
Um **VueFire 3.4 (noch nicht veröffentlicht)** auszuprobieren, führe diese Befehle mit Node.js 24 und pnpm in einer lokalen Kopie des [VueFire-Repositorys](https://github.com/vuejs/vuefire) aus.

```sh
pnpm install --frozen-lockfile
pnpm run build
pnpm pack
```

Ersetze in deinem Vue-Projekt den Beispielpfad durch den Pfad zum erstellten Archiv.

```sh
npm install firebase ./vuefire.tgz
```
<!-- end -->

## Verwendung %{#Usage}%

### Einrichtung %{#Setup}%

[Registriere eine Web-App in deinem Firebase-Projekt](https://firebase.google.com/docs/web/setup#register-app). Kopiere ihr Firebase-Konfigurationsobjekt nach `src/firebase.js` und ersetze damit die Beispielwerte unten.

```js
// src/firebase.js
import { initializeApp } from 'firebase/app'

export const firebaseApp = initializeApp({
  apiKey: '...',
  authDomain: '...',
  projectId: '...',
  appId: '...',
})
```

In Vue 3 registrierst du VueFire, bevor du deine App einhängst. Wenn du Vue 2.7 verwendest, folge stattdessen der [Einrichtung für Vue 2](#Vue-2).

```js{3,4,7}
// src/main.js
import { createApp } from 'vue'
import { VueFire } from 'vuefire'
import { firebaseApp } from './firebase'
import App from './App.vue'

createApp(App).use(VueFire, { firebaseApp }).mount('#app')
```

Jetzt kannst du `useFirestore()` oder `useDatabase()` in deinen Komponenten aufrufen. Füge die Module für [Authentifizierung](./auth.md) oder [App Check](./app-check.md) nur hinzu, wenn deine App sie braucht.

#### Vue 2 %{#Vue-2}%

Installiere `vue-demi` direkt, da die App es importiert. Überspringt dein Paketmanager Installationsskripte, führe anschließend `npx vue-demi-switch 2.7` aus.

::: code-group

```sh [pnpm]
pnpm add vue-demi
```

```sh [yarn]
yarn add vue-demi
```

```sh [npm]
npm install vue-demi
```

:::

Verwende für Vue 2.7 `createApp()` aus `vue-demi` und rufe `VueFire` direkt mit der zurückgegebenen App auf. In Vue 2 delegiert `app.use()` an das globale `Vue.use()` und verliert dabei den Injection-Kontext der einzelnen App. Dadurch kann eine benannte Firebase-App auf die Standard-App zurückfallen.

```ts{1,7-8}
import { createApp, h } from 'vue-demi'
import { VueFire } from 'vuefire'
import App from './App.vue'
import { firebaseApp } from './firebase'

// Vue 2 stellt bereitgestellte Werte den Kindern der Root-Komponente zur Verfügung.
const app = createApp({ render: () => h(App) })
VueFire(app, { firebaseApp })
app.mount('#app')
```

### Composition API %{#Composition-API}%

#### Collections/Listen %{#Collections-Lists}%

Entscheide dich für [Cloud Firestore oder die Realtime Database](https://firebase.google.com/docs/database/rtdb-vs-firestore). VueFire unterstützt beide. Mit den Schaltflächen über dem Code wechselst du zwischen den Beispielen.

- **Firestore** <FirestoreLogo height="24" style="display: inline; fill: currentColor;" /> — [Erstelle eine Datenbank](https://firebase.google.com/docs/firestore/quickstart) und füge dann der Collection `todos` ein Dokument mit einem String-Feld namens `text` und dem Wert `Buy milk` hinzu.
- **Realtime Database** <RtdbLogo width="24" style="display: inline; fill: currentColor;" /> — [Erstelle eine Datenbank](https://firebase.google.com/docs/database/web/start), trage ihre `databaseURL` in `src/firebase.js` ein und setze `todos/first/text` auf `Buy milk`.

Stelle sicher, dass deine App `todos` lesen darf. Ersetze den Inhalt von `src/App.vue` durch das Beispiel für deine Datenbank.

<FirebaseExample>

```vue
<script setup>
import { ref as dbRef } from 'firebase/database'
import { useDatabase, useDatabaseList } from 'vuefire'

const db = useDatabase()
const { data: todos, pending, error } = useDatabaseList(dbRef(db, 'todos'))
</script>

<template>
  <p v-if="error">
    Could not load todos. Check your connection and database read permissions.
  </p>
  <p v-else-if="pending">Loading todos…</p>
  <p v-else-if="!todos.length">No todos yet.</p>
  <ul v-else>
    <li v-for="todo in todos" :key="todo.id">{{ todo.text }}</li>
  </ul>
</template>
```

<!--@include: ../../../README.md#firestore-todos-->

</FirebaseExample>

Starte deine App. Du solltest **Buy milk** sehen. Ändere den Text in der Firebase-Konsole in **Buy oat milk** und beobachte, wie sich die Liste aktualisiert, ohne dass du die Seite neu lädst.

Wenn die Liste leer bleibt, [prüfe die Datenquelle und die Berechtigungen](./troubleshooting.md). Als Nächstes kannst du [ein Todo schreiben](./writing-data.md) oder [die Liste filtern](./querying.md).

Beide Composables geben ein schreibgeschütztes Array-Ref zurück. VueFire verwaltet das Abonnement und hört auf zu lauschen, wenn die Komponente ausgehängt wird. Zum Schreiben von Daten verwendest du das Firebase SDK.

- [Firestore-Dokumentation](https://firebase.google.com/docs/firestore/manage-data/add-data)
- [Realtime-Database-Dokumentation](https://firebase.google.com/docs/database/web/read-and-write)

#### Dokumente/Objekte %{#Documents-Objects}%

Genauso kannst du mit dem Composable `useDocument()`/`useDatabaseObject()` ein reaktives Dokument (Firestore) oder Objekt (Realtime Database) abrufen:

<FirebaseExample>

```vue
<script setup>
import { useDatabase, useDatabaseObject } from 'vuefire'
import { ref as dbRef } from 'firebase/database'

const settings = useDatabaseObject(dbRef(useDatabase(), 'settings/some_id'))
</script>
```

```vue
<script setup>
import { useDocument, useFirestore } from 'vuefire'
import { doc } from 'firebase/firestore'

const settings = useDocument(doc(useFirestore(), 'settings', 'some_id'))
</script>
```

</FirebaseExample>

Das Ref `settings` wird aktualisiert, wenn sich das Dokument oder Objekt ändert.

Wenn du die Daten ändern möchtest, verwende dafür die Firebase-API (z. B. `setDoc()`, `updateDoc()`, `set()` usw.):

- [Firestore-Dokumentation](https://firebase.google.com/docs/firestore/manage-data/add-data)
- [Realtime-Database-Dokumentation](https://firebase.google.com/docs/database/web/read-and-write)

### Options API %{#Options-API}%

<!-- stable -->
Mit VueFire 3.3.0 benötigen die folgenden Options-API-Beispiele Vue 3.3 oder neuer. Nutze unter Vue 2.7 oder Vue 3.2 die [Composition API](#Composition-API) für Datenbankbindungen.
<!-- end -->

<!-- next -->
**VueFire 3.4 (unveröffentlicht)**

Die folgende Einrichtung der Options API verwendet Vue 3. Importiere für [Vue 2.7](./getting-started.md#Vue-2) `createApp` aus `vue-demi` und übergib die Datenbankmodule an `VueFire(app, options)`.
<!-- end -->

Wenn du die [Options API](./options-api-realtime-data.md) bevorzugst, füge beim Registrieren von VueFire das Modul für deine Datenbank hinzu.

<FirebaseExample>

```js{2,9}
import { createApp } from 'vue'
import { VueFire, VueFireDatabaseOptionsAPI } from 'vuefire'
import { firebaseApp } from './firebase'
import App from './App.vue'

const app = createApp(App)
app.use(VueFire, {
  firebaseApp,
  modules: [VueFireDatabaseOptionsAPI()],
})
app.mount('#app')
```

```js{2,9}
import { createApp } from 'vue'
import { VueFire, VueFireFirestoreOptionsAPI } from 'vuefire'
import { firebaseApp } from './firebase'
import App from './App.vue'

const app = createApp(App)
app.use(VueFire, {
  firebaseApp,
  modules: [VueFireFirestoreOptionsAPI()],
})
app.mount('#app')
```

</FirebaseExample>

### Welche API solltest du verwenden? %{#Which-API-should-I-use-}%

Für neue Projekte empfehlen wir die Composition API. Sie funktioniert gut mit TypeScript und braucht keine zusätzlichen VueFire-Module. Lies weiter bei [Echtzeitdaten](./realtime-data.md), um zu lernen, wie du Abfragen bindest und auf Änderungen in der Datenquelle reagierst.
