---
description: Filtere, sortiere und begrenze Firebase-Abfragen in Vue. Übergib VueFire eine reaktive Abfrage, damit die Ergebnisse sich mit den Filtern ändern.
---

# Firebase-Daten abfragen %{#Query-Firebase-data}%

Mit dem modularen Firebase SDK filterst, sortierst und begrenzt du Ergebnisse. Übergib die entstandene Abfrage an VueFire, um das Ergebnis synchron zu halten. Für eine Nuxt-App sieh dir [Echtzeitdaten in Nuxt](/de/nuxt/realtime-data.md) an.

Beginne mit dem [Vue-Plugin](./getting-started.md#Setup). Gib jedem Todo einen String `text` und einen Boolean `done`. Mit den Datenbank-Schaltflächen wechselst du zwischen Realtime Database und Firestore.

## Filtern %{#Filtering}%

Diese Komponente zeigt entweder offene oder erledigte Todos an. Die berechnete Abfrage ändert sich, wenn du die Checkbox umschaltest. VueFire hört auf, auf die vorherige Abfrage zu lauschen, bevor es die neue bindet.

<FirebaseExample>

```vue
<script setup>
import { computed, ref } from 'vue'
import { equalTo, orderByChild, query, ref as dbRef } from 'firebase/database'
import { useDatabase, useDatabaseList } from 'vuefire'

const completed = ref(false)
const source = dbRef(useDatabase(), 'todos')
const filtered = computed(() =>
  query(source, orderByChild('done'), equalTo(completed.value))
)
const { data: todos, pending, error } = useDatabaseList(filtered, {
  ssrKey: 'filtered-todos',
})
</script>

<template>
  <label><input v-model="completed" type="checkbox" /> Show completed</label>
  <p v-if="error">Could not read todos. Check your query and permissions.</p>
  <p v-else-if="pending">Loading…</p>
  <p v-else-if="!todos.length">No matching todos.</p>
  <ul v-else>
    <li v-for="todo in todos" :key="todo.id">{{ todo.text }}</li>
  </ul>
</template>
```

```vue
<script setup>
import { computed, ref } from 'vue'
import { collection, query, where } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

const completed = ref(false)
const source = collection(useFirestore(), 'todos')
const filtered = computed(() =>
  query(source, where('done', '==', completed.value))
)
const { data: todos, pending, error } = useCollection(filtered, {
  ssrKey: 'filtered-todos',
})
</script>

<template>
  <label><input v-model="completed" type="checkbox" /> Show completed</label>
  <p v-if="error">Could not read todos. Check your query and permissions.</p>
  <p v-else-if="pending">Loading…</p>
  <p v-else-if="!todos.length">No matching todos.</p>
  <ul v-else>
    <li v-for="todo in todos" :key="todo.id">{{ todo.text }}</li>
  </ul>
</template>
```

</FirebaseExample>

Beide Beispiele schließen Datensätze ohne Boolean-Feld `done` aus. Wenn die Liste leer bleibt, prüfe den Feldtyp und die ausgewählte Datenbank. Verwende beim serverseitigen Rendering einen [eindeutigen Schlüssel für jede Abfrage](./ssr.md#Manual-SSR-keys).

## Sortieren %{#Sorting}%

Um bis zu zehn Todos alphabetisch sortiert anzuzeigen, ersetze den Inhalt von `<script setup>` im Filterbeispiel durch den passenden Code unten. Entferne das Label mit der Checkbox aus dem Template. Die Bindung verwendet jetzt `firstTen` anstelle von `filtered` und stellt weiterhin `todos`, `pending` und `error` bereit.

<FirebaseExample>

```js
import { limitToFirst, orderByChild, query, ref as dbRef } from 'firebase/database'
import { useDatabase, useDatabaseList } from 'vuefire'

const source = dbRef(useDatabase(), 'todos')
const firstTen = query(source, orderByChild('text'), limitToFirst(10))
const { data: todos, pending, error } = useDatabaseList(firstTen, {
  ssrKey: 'first-ten',
})
```

```js
import { collection, limit, orderBy, query } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

const source = collection(useFirestore(), 'todos')
const firstTen = query(source, orderBy('text'), limit(10))
const { data: todos, pending, error } = useCollection(firstTen, {
  ssrKey: 'first-ten',
})
```

</FirebaseExample>

[Indexiere in der Realtime Database die Felder, die du abfragst](https://firebase.google.com/docs/database/security/indexing-data). [Prüfe in Firestore die Index-Anforderungen](https://firebase.google.com/docs/firestore/query-data/indexing), wenn du Filter und Sortierung kombinierst.

## Einmaliges Lesen %{#One-time-read}%

Wenn du nur das erste Ergebnis brauchst, setze `once: true` an einer [VueFire-Bindung](./realtime-data.md#Fetching-data-once). Für einen expliziten Lesevorgang in einem Event-Handler rufst du das Firebase SDK mit derselben Quelle auf.

<FirebaseExample>

```js
import { get } from 'firebase/database'

async function countTodos() {
  const snapshot = await get(source)
  return snapshot.size
}
```

```js
import { getDocs } from 'firebase/firestore'

async function countTodos() {
  const snapshot = await getDocs(source)
  return snapshot.size
}
```

</FirebaseExample>

Als Nächstes kannst du [Todos hinzufügen, aktualisieren und löschen](./writing-data.md).
