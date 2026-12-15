---
description: Añade, actualiza y elimina datos con el SDK modular de Firebase y observa los cambios en tus vinculaciones de VueFire.
---

# Escribir datos de Firebase %{#Write-Firebase-data}%

VueFire mantiene sincronizado con Firebase un ref de solo lectura. Haz los cambios a través del SDK de Firebase. El listener activo actualiza la lista, incluidos los cambios que hagan otros clientes.

## Añadir, actualizar y eliminar tareas %{#Add-update-and-delete-todos}%

Después de [registrar VueFire](./getting-started.md#Setup), sigue las [instrucciones de configuración de tu base de datos](./getting-started.md#Collections-Lists). En Realtime Database, incluye su `databaseURL` en `src/firebase.js`.

Elige tu base de datos con los botones que hay encima del ejemplo y usa el componente en `src/App.vue`. Usa un emulador o un proyecto de prueba en el que tu app pueda leer y escribir `todos`. El botón de eliminar borra un registro real de la base de datos seleccionada.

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

Añade **Buy milk**, márcala como completada y abre una segunda pestaña. Ambas pestañas deberían mostrar **Reopen**. Elimina ese elemento de prueba y comprueba que desaparece de las dos listas.

## Elegir una operación de escritura %{#Choose-a-write-operation}%

| Objetivo | Realtime Database | Firestore |
| --- | --- | --- |
| Crear un registro con una clave generada | `push` | `addDoc` |
| Sustituir los datos en una ruta conocida | `set` | `setDoc` |
| Cambiar campos concretos | `update` | `updateDoc` |
| Eliminar un registro | `remove` | `deleteDoc` |

Usa la clave o el ID de documento que proporciona VueFire para localizar un registro. No vuelvas a enviar todo el objeto vinculado cuando solo ha cambiado un campo. `updateDoc` de Firestore requiere que el documento exista. Una actualización de Realtime Database puede crear una ruta que no existe.

## Gestionar escrituras fallidas %{#Handle-failed-writes}%

El `error` de la vinculación describe los fallos de lectura. Captura por separado los fallos de escritura. Un cambio local puede aparecer en la interfaz antes de que el servidor acepte la escritura. Espera a la promesa de escritura antes de vaciar el formulario o mostrar una confirmación.

Para ediciones simultáneas que dependen del valor anterior, usa [transacciones de Firestore](https://firebase.google.com/docs/firestore/manage-data/transactions) o [transacciones de Realtime Database](https://firebase.google.com/docs/database/web/read-and-write#save_data_as_transactions). Para mostrar un subconjunto de la lista, [filtra la fuente](./querying.md).

## Referencias %{#References}%

Para un campo de referencia de Firestore, escribe una `DocumentReference`. VueFire puede [seguir esa referencia](./realtime-data.md#References-Firestore-only-) al leer. En Realtime Database, guarda la clave del registro relacionado y vincula su ruta por separado.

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

## Ubicaciones y fechas %{#Locations-and-dates}%

Usa los tipos `GeoPoint` y `Timestamp` de Firestore para las coordenadas geográficas y las fechas. Este ejemplo actualiza un documento existente.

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

## Timestamps del servidor %{#Server-timestamps}%

Usa `serverTimestamp()` para registrar el momento en que Firebase procesa una escritura. Realtime Database almacena los milisegundos transcurridos desde la época Unix. Firestore almacena un Timestamp.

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
