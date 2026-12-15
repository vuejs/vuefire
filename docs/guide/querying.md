---
description: Filter, order and limit Firebase queries in Vue. Pass a reactive query to VueFire to update results when filters change.
---

# Query Firebase data

Use the modular Firebase SDK to filter, order and limit results. Pass the resulting query to VueFire to keep the result in sync. For a Nuxt app, see [Realtime data in Nuxt](/nuxt/realtime-data.md).

Start with [the Vue plugin](./getting-started.md#Setup). Give each todo a `text` string and a `done` boolean. Use the database buttons to switch between Realtime Database and Firestore.

## Filtering

This component displays either open or completed todos. The computed query changes when you toggle the checkbox. VueFire stops listening to the previous query before binding the new one.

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

Both examples exclude records without a boolean `done` field. If the list stays empty, check the field type and the selected database. For server rendering, use a [unique key for each query](./ssr.md#Manual-SSR-keys).

## Sorting

To display up to ten todos in alphabetical order, replace the contents of `<script setup>` in the filtering example with the matching code below. Remove the checkbox label from the template. The binding now uses `firstTen` in place of `filtered` and still provides `todos`, `pending` and `error`.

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

For Realtime Database, [index the fields you query](https://firebase.google.com/docs/database/security/indexing-data). For Firestore, [check index requirements](https://firebase.google.com/docs/firestore/query-data/indexing) when combining filters and ordering.

## One time read

If you only need the initial result, set `once: true` on a [VueFire binding](./realtime-data.md#Fetching-data-once). For an explicit read in an event handler, call the Firebase SDK with the same source.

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

Next, [add, update and delete todos](./writing-data.md).
