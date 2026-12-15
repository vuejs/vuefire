---
description: Utilisez Firestore pour une liste de tâches partagée et Realtime Database pour un message de statut dans la même application Vue.
---

# Utiliser les deux bases de données Firebase dans Vue %{#Use-both-Firebase-databases-in-Vue}%

Une application peut utiliser Firestore pour une liste de tâches partagée et Realtime Database pour un message de statut séparé. Les deux SDK utilisent la même application Firebase. Leurs données et leurs Security Rules sont indépendantes.

## Préparer les données %{#Prepare-the-data}%

[Enregistrez VueFire](/fr/guide/getting-started.md#Setup) et définissez `databaseURL` dans la configuration web, ou [connectez les deux émulateurs](./prototyping.md). Donnez à l’application l’accès en lecture à ces deux sources.

| Base de données | Chemin | Données d’exemple |
| --- | --- | --- |
| Firestore | `todos/first` | Un document dont `text` vaut `Buy milk` |
| Realtime Database | `status` | Un objet dont `message` vaut `Shopping today` |

## Afficher les deux sources %{#Display-both-sources}%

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

Modifiez `status/message` et vérifiez que le message se met à jour sans que la liste change. Modifiez ensuite une tâche dans Firestore. Gérez les [états de chargement et d’erreur](./loading-state.md) séparément, pour qu’une lecture du statut en échec ne masque pas des tâches lisibles.

Écrire dans une base de données ne met pas l’autre à jour. Si vous avez besoin d’une écriture atomique unique, gardez dans la même base de données les enregistrements qui doivent changer ensemble.
