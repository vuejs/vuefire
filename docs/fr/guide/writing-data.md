---
description: Ajoutez, modifiez et supprimez des données avec le SDK Firebase modulaire, et voyez les changements dans vos liaisons VueFire.
---

# Écrire des données Firebase %{#Write-Firebase-data}%

VueFire garde une ref en lecture seule synchronisée avec Firebase. Effectuez les modifications avec le SDK Firebase. L’écouteur actif met la liste à jour, y compris avec les changements venant d’autres clients.

## Ajouter, modifier et supprimer des tâches %{#Add-update-and-delete-todos}%

Après avoir [enregistré VueFire](./getting-started.md#Setup), suivez les [instructions de configuration pour votre base de données](./getting-started.md#Collections-Lists). Pour Realtime Database, ajoutez son `databaseURL` dans `src/firebase.js`.

Choisissez votre base de données avec les boutons au-dessus de l’exemple et utilisez le composant dans `src/App.vue`. Utilisez un émulateur ou un projet de test dans lequel votre application peut lire et écrire `todos`. Le bouton de suppression efface un véritable enregistrement de la base de données sélectionnée.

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

Ajoutez **Buy milk**, marquez la tâche comme terminée et ouvrez un deuxième onglet. Les deux onglets devraient afficher **Reopen**. Supprimez cet élément de test et vérifiez qu’il disparaît des deux listes.

## Choisir une opération d’écriture %{#Choose-a-write-operation}%

| Objectif | Realtime Database | Firestore |
| --- | --- | --- |
| Créer un enregistrement avec une clé générée | `push` | `addDoc` |
| Remplacer les données à un chemin connu | `set` | `setDoc` |
| Modifier certains champs | `update` | `updateDoc` |
| Supprimer un enregistrement | `remove` | `deleteDoc` |

Utilisez la clé ou l’ID de document fourni par VueFire pour localiser un enregistrement. Ne renvoyez pas tout l’objet lié lorsqu’un seul champ a changé. `updateDoc` de Firestore nécessite un document existant. Une mise à jour Realtime Database peut créer un chemin manquant.

## Gérer les écritures échouées %{#Handle-failed-writes}%

L’`error` de la liaison décrit les échecs de lecture. Interceptez les échecs d’écriture séparément. Une modification locale peut apparaître dans l’interface avant que le serveur n’accepte l’écriture. Attendez la promesse de l’écriture avant de vider le formulaire ou d’afficher une confirmation.

Pour des modifications concurrentes qui dépendent de la valeur précédente, utilisez les [transactions Firestore](https://firebase.google.com/docs/firestore/manage-data/transactions) ou les [transactions Realtime Database](https://firebase.google.com/docs/database/web/read-and-write#save_data_as_transactions). Pour afficher une partie de la liste, [filtrez la source](./querying.md).

## Références %{#References}%

Pour un champ de référence Firestore, écrivez une `DocumentReference`. VueFire peut [suivre cette référence](./realtime-data.md#References-Firestore-only-) à la lecture. Pour Realtime Database, stockez la clé de l’enregistrement associé et liez-vous à son chemin séparément.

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

## Lieux et dates %{#Locations-and-dates}%

Utilisez les types `GeoPoint` et `Timestamp` de Firestore pour les coordonnées géographiques et les dates. Cet exemple met à jour un document existant.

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

## Timestamps serveur %{#Server-timestamps}%

Utilisez `serverTimestamp()` pour enregistrer le moment où Firebase traite une écriture. Realtime Database stocke le nombre de millisecondes écoulées depuis l’epoch Unix. Firestore stocke un Timestamp.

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
