---
description: Read Firestore and Realtime Database data in Nuxt pages with auto-imported VueFire composables and reactive sources.
---

# Realtime data in Nuxt

After [configuring the module](./getting-started.md#Configuration), put a binding in a component's `<script setup>`. VueFire reads the initial data, listens for changes in the browser and stops listening when the component unmounts.

These examples use the same `todos` as the getting started guide. Try them with the [local emulators](./emulators.md). Your app needs read permission for each source and write permission for the form below.

## Filter a Firestore collection

Give each document in `todos` a string field named `text` and a boolean field named `done`. Set `done` to `false` on at least one document. Firestore excludes documents where the field is missing from this query.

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

Change `done` to `true` in the console. The item disappears from the list. Give each query a [distinct SSR key](./ssr.md#Choose-an-SSR-key), especially when you show multiple lists from the same collection.

## Add a todo

Save this form in a separate `AddTodo.vue` component and render it next to the list. Write through the Firebase SDK and let the binding update the list. Pushing a second copy into the array would duplicate the work of the listener.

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

## Follow a route parameter

For a page at `app/pages/todos/[id].vue`, use a computed source so the binding follows navigation from one todo to another. In Nuxt 3, use `pages/todos/[id].vue`.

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

## Read a Realtime Database list

Set `vuefire.config.databaseURL` to the URL of your database. Create `todos/first/text` with the value `Buy milk`. This database is separate from Firestore, even when both belong to the same project.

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

Each child's key becomes its `id`. For one record use `useDatabaseObject(dbRef(db, 'todos/first'))`. For writes, import `push`, `update` or `remove` from `firebase/database`. See the [Realtime Database write examples](https://firebase.google.com/docs/database/web/read-and-write) and the [VueFire data guide](/guide/realtime-data.md).
