---
description: Gardez une liaison Firebase dans un composant Vue et enregistrez les changements dans un store Vuex au moyen d’une mutation.
---

# Utiliser VueFire avec Vuex %{#Use-VueFire-with-Vuex}%

Une liaison VueFire peut se trouver dans un composant pendant qu’une mutation Vuex stocke le résultat. Cette approche fonctionne avec le mode strict de Vuex, car l’écouteur met à jour sa propre ref et le store change par l’intermédiaire d’une mutation.

## Créer le store %{#Create-the-store}%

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

Installez le store avec `app.use(store)` avant de monter votre [application Vue](/fr/guide/getting-started.md#Setup).

## Copier les champs dont le store a besoin %{#Copy-the-fields-your-store-needs}%

```vue
<script setup>
import { watchEffect } from 'vue'
import { useStore } from 'vuex'
import { collection } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

const store = useStore()
const todos = useCollection(collection(useFirestore(), 'todos'))

watchEffect(() => {
  const rows = todos.value.map(({ id, text }) => ({ id, text }))
  store.commit('replaceTodos', rows)
})
</script>

<template>
  <p>{{ store.state.todos.length }} todos</p>
</template>
```

Le mappage explicite conserve l’`id` non énumérable de VueFire. L’abonnement s’arrête lorsque ce composant est démonté. Placez la liaison dans votre composant racine si elle doit rester active d’une route à l’autre.

Pour les données personnelles, arrêtez la liaison avec `todos.stop()` avant de vider le store à la déconnexion. Sinon, la mise à jour suivante peut y rétablir les données privées. Créez une nouvelle liaison pour le prochain utilisateur.

Pour enregistrer des modifications, [écrivez dans Firebase](/fr/guide/writing-data.md). Pour Pinia ou des refs Vue existantes, consultez [la liaison à une cible](./subscriptions-external.md).
