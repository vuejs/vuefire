---
description: Filtrez, triez et limitez les requêtes Firebase dans Vue. Passez une requête réactive à VueFire pour mettre à jour les résultats quand les filtres changent.
---

# Interroger les données Firebase %{#Query-Firebase-data}%

Utilisez le SDK Firebase modulaire pour filtrer, trier et limiter les résultats. Passez la requête obtenue à VueFire pour garder le résultat synchronisé. Pour une application Nuxt, consultez [Données en temps réel dans Nuxt](/fr/nuxt/realtime-data.md).

Commencez par [le plugin Vue](./getting-started.md#Setup). Donnez à chaque tâche une chaîne `text` et un booléen `done`. Utilisez les boutons de base de données pour passer de Realtime Database à Firestore.

## Filtrer %{#Filtering}%

Ce composant affiche soit les tâches en cours, soit les tâches terminées. La requête calculée change lorsque vous cochez ou décochez la case. VueFire cesse d’écouter la requête précédente avant de lier la nouvelle.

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

Les deux exemples excluent les enregistrements qui n’ont pas de champ booléen `done`. Si la liste reste vide, vérifiez le type du champ et la base de données sélectionnée. Pour le rendu côté serveur, utilisez une [clé unique pour chaque requête](./ssr.md#Manual-SSR-keys).

## Trier %{#Sorting}%

Pour afficher jusqu’à dix tâches par ordre alphabétique, remplacez le contenu de `<script setup>` dans l’exemple de filtrage par le code correspondant ci-dessous. Retirez du template le libellé de la case à cocher. La liaison utilise désormais `firstTen` au lieu de `filtered` et fournit toujours `todos`, `pending` et `error`.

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

Pour Realtime Database, [indexez les champs que vous interrogez](https://firebase.google.com/docs/database/security/indexing-data). Pour Firestore, [vérifiez les index nécessaires](https://firebase.google.com/docs/firestore/query-data/indexing) lorsque vous combinez filtres et tri.

## Lecture unique %{#One-time-read}%

Si vous n’avez besoin que du résultat initial, définissez `once: true` sur une [liaison VueFire](./realtime-data.md#Fetching-data-once). Pour une lecture explicite dans un gestionnaire d’événement, appelez le SDK Firebase avec la même source.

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

Ensuite, [ajoutez, modifiez et supprimez des tâches](./writing-data.md).
