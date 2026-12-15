---
description: Usa Firestore para una lista de tareas compartida y Realtime Database para un mensaje de estado en la misma app de Vue.
---

# Usar ambas bases de datos de Firebase en Vue %{#Use-both-Firebase-databases-in-Vue}%

Una app puede usar Firestore para una lista de tareas compartida y Realtime Database para un mensaje de estado independiente. Ambos SDK usan la misma app de Firebase. Tienen datos y Security Rules independientes.

## Preparar los datos %{#Prepare-the-data}%

[Registra VueFire](/es/guide/getting-started.md#Setup) y define `databaseURL` en la configuración web, o [conecta ambos emuladores](./prototyping.md). Da a la app acceso de lectura a estas dos fuentes.

| Base de datos | Ruta | Datos de ejemplo |
| --- | --- | --- |
| Firestore | `todos/first` | Un documento con `text` igual a `Buy milk` |
| Realtime Database | `status` | Un objeto con `message` igual a `Shopping today` |

## Mostrar ambas fuentes %{#Display-both-sources}%

```vue
<script setup>
import { ref as dbRef } from 'firebase/database'
import { collection } from 'firebase/firestore'
import {
  useCollection,
  useDatabase,
  useDatabaseObject,
  useFirestore,
} from 'vuefire'

const status = useDatabaseObject(dbRef(useDatabase(), 'status'))
const todos = useCollection(collection(useFirestore(), 'todos'))
</script>

<template>
  <p v-if="status">{{ status.message }}</p>
  <ul>
    <li v-for="todo in todos" :key="todo.id">{{ todo.text }}</li>
  </ul>
</template>
```

Cambia `status/message` y comprueba que el mensaje se actualiza sin que cambie la lista. Después, edita una tarea en Firestore. Gestiona los [estados de carga y error](./loading-state.md) por separado, para que una lectura fallida del estado no oculte las tareas que sí se pueden leer.

Escribir en una base de datos no actualiza la otra. Si necesitas una única escritura atómica, guarda en la misma base de datos los registros que deban cambiar a la vez.
