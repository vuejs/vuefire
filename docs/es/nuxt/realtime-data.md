---
description: Lee datos de Firestore y Realtime Database en páginas de Nuxt con los composables de VueFire importados automáticamente y fuentes reactivas.
---

# Datos en tiempo real en Nuxt %{#Realtime-data-in-Nuxt}%

Después de [configurar el módulo](./getting-started.md#Configuration), coloca una vinculación en el `<script setup>` de un componente. VueFire lee los datos iniciales, escucha los cambios en el navegador y deja de escuchar cuando el componente se desmonta.

Estos ejemplos usan las mismas `todos` que la guía de primeros pasos. Pruébalos con los [emuladores locales](./emulators.md). Tu app necesita permiso de lectura para cada fuente y permiso de escritura para el formulario de más abajo.

## Filtrar una colección de Firestore %{#Filter-a-Firestore-collection}%

Dale a cada documento de `todos` un campo de tipo string llamado `text` y un campo booleano llamado `done`. Establece `done` en `false` en al menos un documento. Firestore excluye de esta consulta los documentos que no tienen el campo.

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

Cambia `done` a `true` en la consola. El elemento desaparece de la lista. Dale a cada consulta una [clave de SSR distinta](./ssr.md#Choose-an-SSR-key), sobre todo cuando muestres varias listas de la misma colección.

## Añadir una tarea %{#Add-a-todo}%

Guarda este formulario en un componente `AddTodo.vue` aparte y renderízalo junto a la lista. Escribe a través del SDK de Firebase y deja que la vinculación actualice la lista. Añadir una segunda copia al array duplicaría el trabajo del listener.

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

## Seguir un parámetro de ruta %{#Follow-a-route-parameter}%

Para una página en `app/pages/todos/[id].vue`, usa una fuente computada para que la vinculación siga la navegación de una tarea a otra. En Nuxt 3, usa `pages/todos/[id].vue`.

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

## Leer una lista de Realtime Database %{#Read-a-Realtime-Database-list}%

Asigna a `vuefire.config.databaseURL` la URL de tu base de datos. Crea `todos/first/text` con el valor `Buy milk`. Esta base de datos es independiente de Firestore, aunque ambas pertenezcan al mismo proyecto.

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

La clave de cada hijo pasa a ser su `id`. Para un solo registro, usa `useDatabaseObject(dbRef(db, 'todos/first'))`. Para escribir, importa `push`, `update` o `remove` desde `firebase/database`. Consulta los [ejemplos de escritura de Realtime Database](https://firebase.google.com/docs/database/web/read-and-write) y la [guía de datos de VueFire](/es/guide/realtime-data.md).
