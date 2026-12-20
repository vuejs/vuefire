---
description: Deklariere Firebase-Bindungen in Vue-Komponenten mit der Options API oder binde und löse eine Quelle aus einer Methode heraus.
---

# Echtzeitdaten mit der Options API %{#Options-API-Realtime-Data}%

Mit der Options API deklarierst du eine feste Quelle in `firebase` oder `firestore` oder bindest sie aus einer Methode heraus, wenn sich die Quelle ändert. Beide Ansätze halten die Daten der Komponente bis zum Aushängen synchron. Verwende das [Firebase SDK, um Änderungen zu schreiben](./writing-data.md).

## Einrichtung %{#Setup}%

<!-- stable -->
Mit VueFire 3.3.0 benötigen die folgenden Options-API-Beispiele Vue 3.3 oder neuer. Nutze unter Vue 2.7 oder Vue 3.2 die [Composition API](./getting-started.md#Composition-API) für Datenbankbindungen.
<!-- end -->

<!-- next -->
**VueFire 3.4 (unveröffentlicht)**

Die folgende Einrichtung der Options API verwendet Vue 3. Importiere für [Vue 2.7](./getting-started.md#Vue-2) `createApp` aus `vue-demi` und übergib die Datenbankmodule an `VueFire(app, options)`.
<!-- end -->

Füge dem [Vue-Plugin](./getting-started.md#Setup) das Modul für jede Datenbank hinzu, die du verwendest. Dieses Vue-3-Beispiel aktiviert beide.

```js
import { createApp } from 'vue'
import { VueFire, VueFireDatabaseOptionsAPI, VueFireFirestoreOptionsAPI } from 'vuefire'
import { firebaseApp } from './firebase'
import App from './App.vue'

const app = createApp(App)
app.use(VueFire, {
  firebaseApp,
  modules: [VueFireDatabaseOptionsAPI(), VueFireFirestoreOptionsAPI()],
})
app.mount('#app')
```

Optionen, die du diesen Modulen übergibst, gelten für Bindungen der Options API. Unter [Globale Optionen](./global-options.md) findest du Standardwerte, die auch für die Composition API gelten.

## Deklarative Bindung %{#Declarative-binding}%

Deklariere in `data()` eine passende Eigenschaft. Initialisiere Listen als leere Arrays und einzelne Datensätze mit `null`.

<FirebaseExample>

```vue
<script>
import { getDatabase, ref as dbRef } from 'firebase/database'
import { firebaseApp } from './firebase'

export default {
  data: () => ({ todos: [] }),
  firebase: {
    todos: dbRef(getDatabase(firebaseApp), 'todos'),
  },
}
</script>

<template>
  <p>{{ todos.length }} todos</p>
</template>
```

```vue
<script>
import { collection, getFirestore } from 'firebase/firestore'
import { firebaseApp } from './firebase'

export default {
  data: () => ({ todos: [] }),
  firestore: {
    todos: collection(getFirestore(firebaseApp), 'todos'),
  },
}
</script>

<template>
  <p>{{ todos.length }} todos</p>
</template>
```

</FirebaseExample>

## Programmatische Bindung %{#Programmatic-binding}%

Bei einer sich ändernden ID beobachtest du eine Prop und bindest die neue Quelle. Die Bind-Methoden geben ein Promise für den ersten Lesevorgang zurück. Bindest du dieselbe Eigenschaft erneut, wird das alte Abonnement entfernt.

<FirebaseExample>

```js
import { getDatabase, ref as dbRef } from 'firebase/database'
import { firebaseApp } from './firebase'

export default {
  props: { id: { type: String, required: true } },
  data: () => ({ todo: null }),
  watch: {
    id: {
      immediate: true,
      handler(id) {
        const source = dbRef(getDatabase(firebaseApp), 'todos/' + id)
        return this.$databaseBind('todo', source)
      },
    },
  },
}
```

```js
import { doc, getFirestore } from 'firebase/firestore'
import { firebaseApp } from './firebase'

export default {
  props: { id: { type: String, required: true } },
  data: () => ({ todo: null }),
  watch: {
    id: {
      immediate: true,
      handler(id) {
        const source = doc(getFirestore(firebaseApp), 'todos', id)
        return this.$firestoreBind('todo', source)
      },
    },
  },
}
```

</FirebaseExample>

## Bindung lösen / Änderungen abbestellen %{#Unbinding-Unsubscribing-to-changes}%

VueFire löst jede in einer Komponente gebundene Referenz automatisch, wenn nötig. Trotzdem möchtest du das vielleicht selbst tun, etwa um keine Updates eines Dokuments oder einer Collection mehr anzuzeigen oder weil sich der Benutzer abgemeldet hat und keine Berechtigung mehr hat.

<FirebaseExample>

```js
// Database-Updates abbestellen
this.$databaseUnbind('user')
this.$databaseUnbind('documents')
```

```js
// Firestore-Updates abbestellen
this.$firestoreUnbind('user')
this.$firestoreUnbind('documents')
```

</FirebaseExample>

Jeder der folgenden Aufrufe ist eine Alternative. Binde die Eigenschaft vor jedem weiteren Versuch erneut, da der erste Aufruf die Bindung entfernt.

Standardmäßig **setzt VueFire eine gebundene Eigenschaft nicht zurück**, aber du kannst dieses Verhalten anpassen, indem du `$databaseUnbind()` oder `$firestoreUnbind()` ein zweites Argument übergibst:

<FirebaseExample>

```js
// Standardverhalten: die Eigenschaft nach dem Lösen der Bindung unverändert lassen
this.$databaseUnbind('user')
// entspricht
this.$databaseUnbind('user', false)
// Danach behält this.user seinen Wert, z. B. { name: 'Eduardo' }

// setzt du den zweiten Parameter auf `true`, wird die Eigenschaft auf einen Standardwert zurückgesetzt
// für Referenzen, die als primitive Werte oder Objekte gebunden sind, ist dieser Standardwert `null`
this.$databaseUnbind('user', true)
// Danach gilt this.user === null.

// für Referenzen, die als Arrays gebunden sind, ist dieser Standardwert ein leeres Array
this.$databaseUnbind('documents', true)
// this.documents === []

// mit einer Funktion statt `true` legst du fest, auf welchen Wert die Eigenschaft zurückgesetzt wird
this.$databaseUnbind('user', () => ({ name: 'unregistered' }))
// this.user === { name: 'unregistered' }

```

```js
// Standardmäßig behält die Eigenschaft ihren aktuellen Wert.
this.$firestoreUnbind('user')
this.$firestoreUnbind('user', false)
// this.user === { name: 'Eduardo' }

// Übergib true, um ein Dokument auf null zurückzusetzen.
this.$firestoreUnbind('user', true)
// this.user === null

// mit der Funktionssyntax den Wert anpassen
this.$firestoreUnbind('user', () => ({ name: 'unregistered' }))
// this.user === { name: 'unregistered' }

// Übergib true, um eine Collection auf ein leeres Array zurückzusetzen.
this.$firestoreUnbind('documents', true)
// this.documents === []
```

</FirebaseExample>

Du kannst dieses Verhalten auch schon beim _Binden_ mit der Option `reset` anpassen:

<FirebaseExample>

```js
// einen booleschen Wert für reset verwenden
await this.$databaseBind('user', userRef)
this.$databaseBind('user', otherUserRef, { reset: true })
// bevor der Benutzer zum ersten Mal abgerufen wurde, gilt
// this.user === null
```

```js
// einen booleschen Wert für reset verwenden
await this.$firestoreBind('user', userRef)
this.$firestoreBind('user', otherUserRef, { reset: true })
// bevor der Benutzer zum ersten Mal abgerufen wurde, gilt
// this.user === null
```

</FirebaseExample>

Du kannst dieses Verhalten auch global ändern, wenn du das Options-API-Modul hinzufügst:

<FirebaseExample>

```ts
VueFireDatabaseOptionsAPI({
  reset: true,
})
```

```ts
VueFireFirestoreOptionsAPI({
  reset: true,
})
```

</FirebaseExample>
