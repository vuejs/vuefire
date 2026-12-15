---
description: Passez une ref Vue existante comme cible d’une liaison VueFire et gérez la durée de vie de l’abonnement dans un store Pinia.
---

# Lier des données Firebase à une ref existante %{#Bind-Firebase-data-to-an-existing-ref}%

Pour réutiliser une ref Vue, passez-la comme `target` d’une liaison. VueFire met la ref à jour lorsque la source change. L’écouteur appartient à la portée dans laquelle vous le créez.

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

Créez une seule liaison dans un [setup store Pinia](https://pinia.vuejs.org/cookbook/composables.html#setup-stores) pour partager une liste entre composants. Installez VueFire et Pinia avant d’utiliser le store.

```js
import { defineStore } from 'pinia'
import { collection } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

export const useTodoStore = defineStore('todos', () => {
  const todos = useCollection(collection(useFirestore(), 'todos'))
  return { todos }
})
```

Le store peut survivre aux composants individuels. Pour les données propres à un utilisateur, utilisez une [source réactive](../guide/realtime-data.md#Switch-subscriptions) qui devient `null` à la déconnexion, et passez `{ reset: true }` pour que le store ne conserve pas les données de l’utilisateur précédent. Utilisez le [SDK Firebase pour les écritures](../guide/writing-data.md) et [attendez les lectures en cours](../guide/ssr.md#Usage-outside-of-components) lorsque le rendu a lieu en dehors d’un composant.
