---
description: Distingue una carga inicial de un resultado vacío de Firebase o de una lectura fallida con los refs pending y error de VueFire.
---

# Estados de carga, vacío y error %{#Loading-empty-and-error-states}%

Una colección empieza con un array vacío. Revisa `pending` y `error` antes de decidir si muestras un estado vacío. Este ejemplo supone que ya has [registrado VueFire](/es/guide/getting-started.md#Setup) y creado una colección de Firestore llamada `todos`.

```vue
<script setup>
import { collection } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

const { data: todos, pending, error } = useCollection(
  collection(useFirestore(), 'todos')
)
</script>

<template>
  <section aria-label="Todos" :aria-busy="pending">
    <p v-if="error" role="alert">Could not load todos. Check your access.</p>
    <p v-else-if="pending" role="status">Loading todos…</p>
    <p v-else-if="!todos.length">No todos yet. Add your first one.</p>
    <ul v-else>
      <li v-for="todo in todos" :key="todo.id">{{ todo.text }}</li>
    </ul>
  </section>
</template>
```

Primero [configura Realtime Database](../guide/getting-started.md#Collections-Lists), añade `databaseURL` a la configuración de Firebase y asigna el valor `Buy milk` a `todos/first/text` en esa base de datos. En Realtime Database, sustituye el script por el siguiente y conserva la plantilla.

```vue
<script setup>
import { ref as dbRef } from 'firebase/database'
import { useDatabase, useDatabaseList } from 'vuefire'

const { data: todos, pending, error } = useDatabaseList(
  dbRef(useDatabase(), 'todos')
)
</script>
```

## Probar los estados %{#Test-the-states}%

1. Abre la app con una fuente `todos` vacía y con permiso de lectura. Deberías ver el mensaje de lista vacía en cuanto termine la lectura inicial.
2. [Añade una tarea](/es/guide/writing-data.md). La lista debería sustituir al mensaje de lista vacía.
3. En un [emulador local](./prototyping.md), deniega la lectura y recarga. Deberías ver el mensaje de acceso. Restablece la regla y recarga para probar la recuperación.

Desde la versión 3.3, VueFire borra los datos cuando se deniega el permiso. Por eso la comprobación del error va antes que la de la lista vacía. Una escritura fallida es independiente de una suscripción fallida. Captúrala en el manejador de envío del formulario.
