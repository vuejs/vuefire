---
description: Filtra, ordena y limita consultas de Firebase en Vue. Pasa una consulta reactiva a VueFire para actualizar los resultados cuando cambian los filtros.
---

# Consultar datos de Firebase %{#Query-Firebase-data}%

Usa el SDK modular de Firebase para filtrar, ordenar y limitar los resultados. Pasa la consulta resultante a VueFire para mantener el resultado sincronizado. Para una app de Nuxt, consulta [Datos en tiempo real en Nuxt](/es/nuxt/realtime-data.md).

Empieza con [el plugin de Vue](./getting-started.md#Setup). Dale a cada tarea un string `text` y un booleano `done`. Usa los botones de base de datos para cambiar entre Realtime Database y Firestore.

## Filtrar %{#Filtering}%

Este componente muestra las tareas pendientes o las completadas. La consulta computada cambia cuando marcas o desmarcas la casilla. VueFire deja de escuchar la consulta anterior antes de vincular la nueva.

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

Ambos ejemplos excluyen los registros que no tienen un campo booleano `done`. Si la lista sigue vacía, comprueba el tipo del campo y la base de datos seleccionada. Para el renderizado en el servidor, usa una [clave única para cada consulta](./ssr.md#Manual-SSR-keys).

## Ordenar %{#Sorting}%

Para mostrar hasta diez tareas en orden alfabético, sustituye el contenido de `<script setup>` del ejemplo de filtrado por el código correspondiente de abajo. Quita de la plantilla la etiqueta de la casilla. Ahora la vinculación usa `firstTen` en lugar de `filtered` y sigue proporcionando `todos`, `pending` y `error`.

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

En Realtime Database, [indexa los campos que consultas](https://firebase.google.com/docs/database/security/indexing-data). En Firestore, [revisa los requisitos de índices](https://firebase.google.com/docs/firestore/query-data/indexing) cuando combines filtros y ordenación.

## Lectura única %{#One-time-read}%

Si solo necesitas el resultado inicial, establece `once: true` en una [vinculación de VueFire](./realtime-data.md#Fetching-data-once). Para hacer una lectura explícita en un manejador de eventos, llama al SDK de Firebase con la misma fuente.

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

A continuación, [añade, actualiza y elimina tareas](./writing-data.md).
