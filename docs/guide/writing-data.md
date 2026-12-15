---
description: Add, update and delete data with the modular Firebase SDK and see the changes in your VueFire bindings.
---

# Write Firebase data

VueFire keeps a readonly ref in sync with Firebase. Make changes through the Firebase SDK. The active listener updates the list, including changes from other clients.

## Add, update and delete todos

After [registering VueFire](./getting-started.md#Setup), follow the [setup instructions for your database](./getting-started.md#Collections-Lists). For Realtime Database, include its `databaseURL` in `src/firebase.js`.

Choose your database with the buttons above the example and use the component in `src/App.vue`. Use an emulator or test project where your app can read and write `todos`. The delete button removes a real record from the selected database.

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

Add **Buy milk**, mark it complete and open a second tab. Both tabs should show **Reopen**. Delete that test item and confirm it disappears from both lists.

## Choose a write operation

| Intent | Realtime Database | Firestore |
| --- | --- | --- |
| Create a record with a generated key | `push` | `addDoc` |
| Replace data at a known path | `set` | `setDoc` |
| Change specific fields | `update` | `updateDoc` |
| Delete a record | `remove` | `deleteDoc` |

Use the key or document ID supplied by VueFire to locate a record. Do not send the entire bound object back when only one field changed. Firestore's `updateDoc` requires an existing document. A Realtime Database update can create a missing path.

## Handle failed writes

The binding's `error` describes read failures. Catch write failures separately. A local change can appear in the UI before the server accepts the write. Wait for the write promise before clearing the form or showing confirmation.

For concurrent edits that depend on the previous value, use [Firestore transactions](https://firebase.google.com/docs/firestore/manage-data/transactions) or [Realtime Database transactions](https://firebase.google.com/docs/database/web/read-and-write#save_data_as_transactions). To show a subset of the list, [filter the source](./querying.md).

## References

For a Firestore reference field, write a `DocumentReference`. VueFire can [follow that reference](./realtime-data.md#References-Firestore-only-) when reading. For Realtime Database, store the related record's key and bind to its path separately.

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

## Locations and dates

Use Firestore's `GeoPoint` and `Timestamp` types for geographical coordinates and dates. This example updates an existing document.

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

## Server timestamps

Use `serverTimestamp()` to record when Firebase processes a write. Realtime Database stores milliseconds since the Unix epoch. Firestore stores a Timestamp.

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
