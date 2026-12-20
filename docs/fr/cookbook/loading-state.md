---
description: Distinguez un chargement initial d’un résultat Firebase vide ou d’une lecture échouée grâce aux refs pending et error de VueFire.
---

# États de chargement, vide et d’erreur %{#Loading-empty-and-error-states}%

Une collection commence par un tableau vide. Vérifiez `pending` et `error` avant de décider d’afficher un état vide. Cet exemple suppose que vous avez [enregistré VueFire](/fr/guide/getting-started.md#Setup) et créé une collection Firestore nommée `todos`.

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

[Configurez d’abord Realtime Database](../guide/getting-started.md#Collections-Lists), ajoutez `databaseURL` à la configuration Firebase et définissez `todos/first/text` sur `Buy milk` dans cette base. Pour Realtime Database, remplacez le script par le suivant et gardez le template.

```vue
<script setup>
import { ref as dbRef } from 'firebase/database'
import { useDatabase, useDatabaseList } from 'vuefire'

const { data: todos, pending, error } = useDatabaseList(
  dbRef(useDatabase(), 'todos')
)
</script>
```

## Tester les états %{#Test-the-states}%

1. Ouvrez l’application avec une source `todos` vide et lisible. Le message d’état vide doit apparaître une fois la lecture initiale terminée.
2. [Ajoutez une tâche](/fr/guide/writing-data.md). La liste doit remplacer le message d’état vide.
3. Dans un [émulateur local](./prototyping.md), refusez la lecture et rechargez. Le message d’accès doit apparaître. Rétablissez la règle et rechargez pour tester le retour à la normale.

Depuis la version 3.3, VueFire vide les données lorsque l’autorisation est refusée. C’est pourquoi la vérification de l’erreur précède celle de la liste vide. Une écriture échouée est distincte d’un abonnement échoué. Interceptez-la dans le gestionnaire de soumission du formulaire.
