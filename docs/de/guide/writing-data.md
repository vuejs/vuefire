---
description: Füge Daten mit dem modularen Firebase SDK hinzu, aktualisiere oder lösche sie und sieh die Änderungen in deinen VueFire-Bindungen.
---

# Firebase-Daten schreiben %{#Write-Firebase-data}%

VueFire hält ein schreibgeschütztes Ref mit Firebase synchron. Änderungen nimmst du über das Firebase SDK vor. Der aktive Listener aktualisiert die Liste, auch bei Änderungen von anderen Clients.

## Todos hinzufügen, aktualisieren und löschen %{#Add-update-and-delete-todos}%

Nachdem du [VueFire registriert](./getting-started.md#Setup) hast, folge der [Einrichtungsanleitung für deine Datenbank](./getting-started.md#Collections-Lists). Trage für die Realtime Database ihre `databaseURL` in `src/firebase.js` ein.

Wähle deine Datenbank mit den Schaltflächen über dem Beispiel und verwende die Komponente in `src/App.vue`. Nutze einen Emulator oder ein Testprojekt, in dem deine App `todos` lesen und schreiben darf. Die Löschen-Schaltfläche entfernt einen echten Datensatz aus der ausgewählten Datenbank.

<FirebaseExample>

```vue
<script setup>
import { ref } from 'vue'
import { child, push, ref as dbRef, remove, update } from 'firebase/database'
import { useDatabase, useDatabaseList } from 'vuefire'

const source = dbRef(useDatabase(), 'todos')
const { data: todos, pending, error } = useDatabaseList(source)

const add = (text) => push(source, { text, done: false })
const toggle = (todo) => update(child(source, todo.id), { done: !todo.done })
const discard = (todo) => remove(child(source, todo.id))

const text = ref('')
const saving = ref(false)
const message = ref('')

async function save(action) {
  if (saving.value) return
  saving.value = true
  message.value = ''
  try {
    await action()
  } catch {
    message.value = 'Could not save. Check your connection and write permissions.'
  } finally {
    saving.value = false
  }
}

async function submit() {
  const value = text.value.trim()
  if (!value) return
  await save(async () => {
    await add(value)
    text.value = ''
  })
}
</script>

<template>
  <form @submit.prevent="submit">
    <label>New todo <input v-model="text" :disabled="saving" /></label>
    <button :disabled="saving || !text.trim()">Add</button>
  </form>
  <p v-if="message" role="alert">{{ message }}</p>
  <p v-if="error">Could not read the list. Check your read permissions.</p>
  <p v-else-if="pending">Loading…</p>
  <p v-else-if="!todos.length">No todos yet.</p>
  <ul v-else>
    <li v-for="todo in todos" :key="todo.id">
      {{ todo.text }}
      <button :disabled="saving" @click="save(() => toggle(todo))">
        {{ todo.done ? 'Reopen' : 'Complete' }}
      </button>
      <button :disabled="saving" @click="save(() => discard(todo))">Delete</button>
    </li>
  </ul>
</template>
```

```vue
<script setup>
import { ref } from 'vue'
import { addDoc, collection, deleteDoc, doc, updateDoc } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

const source = collection(useFirestore(), 'todos')
const { data: todos, pending, error } = useCollection(source)

const add = (text) => addDoc(source, { text, done: false })
const toggle = (todo) => updateDoc(doc(source, todo.id), { done: !todo.done })
const discard = (todo) => deleteDoc(doc(source, todo.id))

const text = ref('')
const saving = ref(false)
const message = ref('')

async function save(action) {
  if (saving.value) return
  saving.value = true
  message.value = ''
  try {
    await action()
  } catch {
    message.value = 'Could not save. Check your connection and write permissions.'
  } finally {
    saving.value = false
  }
}

async function submit() {
  const value = text.value.trim()
  if (!value) return
  await save(async () => {
    await add(value)
    text.value = ''
  })
}
</script>

<template>
  <form @submit.prevent="submit">
    <label>New todo <input v-model="text" :disabled="saving" /></label>
    <button :disabled="saving || !text.trim()">Add</button>
  </form>
  <p v-if="message" role="alert">{{ message }}</p>
  <p v-if="error">Could not read the list. Check your read permissions.</p>
  <p v-else-if="pending">Loading…</p>
  <p v-else-if="!todos.length">No todos yet.</p>
  <ul v-else>
    <li v-for="todo in todos" :key="todo.id">
      {{ todo.text }}
      <button :disabled="saving" @click="save(() => toggle(todo))">
        {{ todo.done ? 'Reopen' : 'Complete' }}
      </button>
      <button :disabled="saving" @click="save(() => discard(todo))">Delete</button>
    </li>
  </ul>
</template>
```

</FirebaseExample>

Füge **Buy milk** hinzu, markiere es als erledigt und öffne einen zweiten Tab. Beide Tabs sollten **Reopen** anzeigen. Lösche diesen Testeintrag und prüfe, ob er aus beiden Listen verschwindet.

## Einen Schreibvorgang wählen %{#Choose-a-write-operation}%

| Absicht | Realtime Database | Firestore |
| --- | --- | --- |
| Datensatz mit generiertem Schlüssel anlegen | `push` | `addDoc` |
| Daten unter einem bekannten Pfad ersetzen | `set` | `setDoc` |
| Bestimmte Felder ändern | `update` | `updateDoc` |
| Datensatz löschen | `remove` | `deleteDoc` |

Verwende den Schlüssel bzw. die Dokument-ID, die VueFire bereitstellt, um einen Datensatz zu finden. Schick nicht das ganze gebundene Objekt zurück, wenn sich nur ein Feld geändert hat. `updateDoc` in Firestore setzt ein existierendes Dokument voraus. Ein Update in der Realtime Database kann einen fehlenden Pfad anlegen.

## Fehlgeschlagene Schreibvorgänge behandeln %{#Handle-failed-writes}%

Das `error` der Bindung beschreibt Fehler beim Lesen. Fehler beim Schreiben fängst du separat ab. Eine lokale Änderung kann in der Oberfläche erscheinen, bevor der Server den Schreibvorgang akzeptiert. Warte auf das Promise des Schreibvorgangs, bevor du das Formular leerst oder eine Bestätigung anzeigst.

Für gleichzeitige Bearbeitungen, die vom vorherigen Wert abhängen, verwendest du [Firestore-Transaktionen](https://firebase.google.com/docs/firestore/manage-data/transactions) oder [Transaktionen der Realtime Database](https://firebase.google.com/docs/database/web/read-and-write#save_data_as_transactions). Um einen Teil der Liste anzuzeigen, [filterst du die Quelle](./querying.md).

## Referenzen %{#References}%

Für ein Referenzfeld in Firestore schreibst du eine `DocumentReference`. VueFire kann dieser [Referenz beim Lesen folgen](./realtime-data.md#References-Firestore-only-). In der Realtime Database speicherst du den Schlüssel des zugehörigen Datensatzes und bindest dessen Pfad separat.

```js
import { doc, updateDoc } from 'firebase/firestore'
import { useFirestore } from 'vuefire'

const db = useFirestore()
function assignTodo(todoId, userId) {
  return updateDoc(doc(db, 'todos', todoId), {
    owner: doc(db, 'users', userId),
  })
}
```

## Orte und Datumsangaben %{#Locations-and-dates}%

Verwende für geografische Koordinaten und Datumsangaben die Firestore-Typen `GeoPoint` und `Timestamp`. Dieses Beispiel aktualisiert ein existierendes Dokument.

```js
import { doc, GeoPoint, Timestamp, updateDoc } from 'firebase/firestore'
import { useFirestore } from 'vuefire'

const event = doc(useFirestore(), 'events', 'first')
function scheduleEvent(date) {
  return updateDoc(event, {
    location: new GeoPoint(48.8588, 2.277),
    date: Timestamp.fromDate(date),
  })
}
```

## Server-Timestamps %{#Server-timestamps}%

Mit `serverTimestamp()` hältst du fest, wann Firebase einen Schreibvorgang verarbeitet. Die Realtime Database speichert Millisekunden seit der Unix-Epoche, Firestore einen Timestamp.

<FirebaseExample>

```js
import { push, ref as dbRef, serverTimestamp } from 'firebase/database'
import { useDatabase } from 'vuefire'

const todos = dbRef(useDatabase(), 'todos')
function addTodo(text) {
  return push(todos, { text, done: false, createdAt: serverTimestamp() })
}
```

```js
import { addDoc, collection, serverTimestamp } from 'firebase/firestore'
import { useFirestore } from 'vuefire'

const todos = collection(useFirestore(), 'todos')
function addTodo(text) {
  return addDoc(todos, { text, done: false, createdAt: serverTimestamp() })
}
```

</FirebaseExample>
