---
description: Pasa un ref de Vue existente como destino de una vinculación de VueFire y gestiona la duración de la suscripción en un store de Pinia.
---

# Vincular datos de Firebase a un ref existente %{#Bind-Firebase-data-to-an-existing-ref}%

Para reutilizar un ref de Vue, pásalo como `target` de una vinculación. VueFire actualiza el ref cuando cambia la fuente. El listener pertenece al ámbito en el que lo creas.

```vue
<script setup>
import { ref } from 'vue'
import { collection } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

const todos = ref([])
const source = collection(useFirestore(), 'todos')
const { pending, error } = useCollection(source, { target: todos })
</script>

<template>
  <p v-if="error">Could not load todos.</p>
  <p v-else-if="pending">Loading…</p>
  <p v-else>{{ todos.length }} todos</p>
</template>
```

## Pinia %{#Pinia}%

Crea una vinculación en un [setup store de Pinia](https://pinia.vuejs.org/cookbook/composables.html#setup-stores) para compartir una lista entre componentes. Instala VueFire y Pinia antes de usar el store.

```js
import { defineStore } from 'pinia'
import { collection } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

export const useTodoStore = defineStore('todos', () => {
  const todos = useCollection(collection(useFirestore(), 'todos'))
  return { todos }
})
```

El store puede sobrevivir a los componentes individuales. Para los datos específicos del usuario, usa una [fuente reactiva](../guide/realtime-data.md#Switch-subscriptions) que pase a ser `null` al cerrar sesión, y pasa `{ reset: true }` para que el store no conserve los datos del usuario anterior. Usa el [SDK de Firebase para las escrituras](../guide/writing-data.md) y [espera a las lecturas pendientes](../guide/ssr.md#Usage-outside-of-components) cuando renderices fuera de un componente.
