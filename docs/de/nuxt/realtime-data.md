---
description: Lies Daten aus Firestore und der Realtime Database in Nuxt-Seiten mit automatisch importierten VueFire-Composables und reaktiven Quellen.
---

# Echtzeitdaten in Nuxt %{#Realtime-data-in-Nuxt}%

Nachdem du [das Modul konfiguriert](./getting-started.md#Configuration) hast, legst du eine Bindung im `<script setup>` einer Komponente an. VueFire liest die Anfangsdaten, hört im Browser auf Änderungen und hört damit auf, wenn die Komponente ausgehängt wird.

Diese Beispiele verwenden dieselben `todos` wie der Leitfaden „Erste Schritte“. Probier sie mit den [lokalen Emulatoren](./emulators.md) aus. Deine App braucht Leseberechtigung für jede Quelle und Schreibberechtigung für das Formular unten.

## Eine Firestore-Collection filtern %{#Filter-a-Firestore-collection}%

Gib jedem Dokument in `todos` ein String-Feld namens `text` und ein Boolean-Feld namens `done`. Setze `done` bei mindestens einem Dokument auf `false`. Firestore schließt Dokumente, denen das Feld fehlt, von dieser Abfrage aus.

```vue
<script setup>
import { collection, query, where } from 'firebase/firestore'

const db = useFirestore()
const openTodos = query(collection(db, 'todos'), where('done', '==', false))
const { data: todos, pending, error } = useCollection(openTodos, {
  ssrKey: 'open-todos',
})
</script>

<template>
  <p v-if="error">Could not read todos. Check your Firestore rules.</p>
  <p v-else-if="pending">Loading todos…</p>
  <p v-else-if="!todos.length">All done!</p>
  <ul v-else>
    <li v-for="todo in todos" :key="todo.id">{{ todo.text }}</li>
  </ul>
</template>
```

Ändere `done` in der Konsole auf `true`. Der Eintrag verschwindet aus der Liste. Gib jeder Abfrage einen [eigenen SSR-Schlüssel](./ssr.md#Choose-an-SSR-key), besonders wenn du mehrere Listen aus derselben Collection anzeigst.

## Ein Todo hinzufügen %{#Add-a-todo}%

Speichere dieses Formular in einer eigenen Komponente `AddTodo.vue` und rendere sie neben der Liste. Schreibe über das Firebase SDK und lass die Bindung die Liste aktualisieren. Würdest du eine zweite Kopie in das Array pushen, würdest du die Arbeit des Listeners doppelt erledigen.

```vue
<script setup>
import { addDoc, collection } from 'firebase/firestore'

const todosRef = collection(useFirestore(), 'todos')
const text = ref('')
const saving = ref(false)
const message = ref('')

async function addTodo() {
  const value = text.value.trim()
  if (!value || saving.value) return
  saving.value = true
  message.value = ''
  try {
    await addDoc(todosRef, { text: value, done: false })
    text.value = ''
  } catch {
    message.value = 'Could not save this todo. Check your write permissions.'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <form @submit.prevent="addTodo">
    <label>New todo <input v-model="text" :disabled="saving" /></label>
    <button :disabled="saving || !text.trim()">Add todo</button>
    <p v-if="message" role="alert">{{ message }}</p>
  </form>
</template>
```

## Einem Routenparameter folgen %{#Follow-a-route-parameter}%

Für eine Seite unter `app/pages/todos/[id].vue` verwendest du eine berechnete Quelle, damit die Bindung der Navigation von einem Todo zum nächsten folgt. In Nuxt 3 verwendest du `pages/todos/[id].vue`.

```vue
<script setup>
import { doc } from 'firebase/firestore'

const route = useRoute()
const db = useFirestore()
const source = computed(() => {
  const id = route.params.id
  return typeof id === 'string' && id ? doc(db, 'todos', id) : null
})
const { data: todo, pending, error } = useDocument(source)
</script>

<template>
  <p v-if="error">Could not read this todo.</p>
  <p v-else-if="pending">Loading todo…</p>
  <h1 v-else-if="todo">{{ todo.text }}</h1>
  <p v-else>Todo not found.</p>
</template>
```

## Eine Liste aus der Realtime Database lesen %{#Read-a-Realtime-Database-list}%

Setze `vuefire.config.databaseURL` auf die URL deiner Datenbank. Lege `todos/first/text` mit dem Wert `Buy milk` an. Diese Datenbank ist von Firestore getrennt, auch wenn beide zum selben Projekt gehören.

```vue
<script setup>
import { ref as dbRef } from 'firebase/database'

const db = useDatabase()
const { data: todos, pending, error } = useDatabaseList(dbRef(db, 'todos'))
</script>

<template>
  <p v-if="error">Could not read todos. Check the database URL and rules.</p>
  <p v-else-if="pending">Loading todos…</p>
  <p v-else-if="!todos.length">No todos yet.</p>
  <ul v-else>
    <li v-for="todo in todos" :key="todo.id">{{ todo.text }}</li>
  </ul>
</template>
```

Der Schlüssel jedes Kindelements wird zu seiner `id`. Für einen einzelnen Datensatz verwendest du `useDatabaseObject(dbRef(db, 'todos/first'))`. Zum Schreiben importierst du `push`, `update` oder `remove` aus `firebase/database`. Sieh dir dazu die [Schreibbeispiele für die Realtime Database](https://firebase.google.com/docs/database/web/read-and-write) und den [Datenleitfaden von VueFire](/de/guide/realtime-data.md) an.
