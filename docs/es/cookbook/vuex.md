---
description: Mantén una vinculación de Firebase en un componente de Vue y confirma los cambios en un store de Vuex mediante una mutación.
---

# Usar VueFire con Vuex %{#Use-VueFire-with-Vuex}%

Una vinculación de VueFire puede vivir en un componente mientras una mutación de Vuex guarda el resultado. Este enfoque funciona con el modo estricto de Vuex, porque el listener actualiza su propio ref y el store cambia mediante una mutación.

## Crear el store %{#Create-the-store}%

```js
// src/store.js
import { createStore } from 'vuex'

export const store = createStore({
  strict: true,
  state: () => ({ todos: [] }),
  mutations: {
    replaceTodos(state, todos) {
      state.todos = todos
    },
  },
})
```

Instala el store con `app.use(store)` antes de montar tu [app de Vue](/es/guide/getting-started.md#Setup).

## Copiar los campos que necesita tu store %{#Copy-the-fields-your-store-needs}%

Monta un único componente de enlace para `store.state.todos`. Los demás componentes leen los datos del store. Al desmontar el componente responsable, se vacía la lista para todos.

```vue
<script setup>
import { onBeforeUnmount, watchEffect } from 'vue'
import { useStore } from 'vuex'
import { collection } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

const store = useStore()
const todos = useCollection(collection(useFirestore(), 'todos'))

const stopCopy = watchEffect(() => {
  const rows = todos.value.map(({ id, text }) => ({ id, text }))
  store.commit('replaceTodos', rows)
})

let cleared = false
function clearUserTodos() {
  if (cleared) return
  cleared = true
  stopCopy()
  todos.stop()
  store.commit('replaceTodos', [])
}

onBeforeUnmount(clearUserTodos)
defineExpose({ clearUserTodos })
</script>

<template>
  <p>{{ store.state.todos.length }} todos</p>
</template>
```

El mapeo explícito conserva el `id` no enumerable de VueFire. La suscripción se detiene cuando este componente se desmonta. Coloca la vinculación en tu componente raíz si debe seguir activa entre rutas.

Para tareas privadas, usa una colección por usuario como `collection(db, "users", uid, "todos")`. Desde el componente padre, accede al método de limpieza expuesto mediante una referencia de plantilla al componente de vinculación. Para datos de usuario, llama a `clearUserTodos()` al cerrar sesión y antes de cambiar de cuenta. Detén primero el efecto de copia para que una actualización pendiente no restaure los datos del usuario anterior. Desmonta el componente antes de montar una nueva instancia para el siguiente usuario. Cada instancia gestiona una única vinculación y un único efecto de copia.

Para guardar las ediciones, [escribe en Firebase](/es/guide/writing-data.md). Para Pinia o refs de Vue existentes, consulta [cómo vincular a un destino](./subscriptions-external.md).
