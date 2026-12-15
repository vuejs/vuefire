---
description: Lisez des données Firestore et Realtime Database dans les pages Nuxt avec les composables VueFire importés automatiquement et des sources réactives.
---

# Données en temps réel dans Nuxt %{#Realtime-data-in-Nuxt}%

Après avoir [configuré le module](./getting-started.md#Configuration), placez une liaison dans le `<script setup>` d’un composant. VueFire lit les données initiales, écoute les changements dans le navigateur et cesse d’écouter lorsque le composant est démonté.

Ces exemples utilisent les mêmes `todos` que le guide de démarrage. Essayez-les avec les [émulateurs locaux](./emulators.md). Votre application a besoin de l’autorisation de lecture pour chaque source et de l’autorisation d’écriture pour le formulaire ci-dessous.

## Filtrer une collection Firestore %{#Filter-a-Firestore-collection}%

Donnez à chaque document de `todos` un champ de type chaîne nommé `text` et un champ booléen nommé `done`. Définissez `done` à `false` sur au moins un document. Firestore exclut de cette requête les documents qui n’ont pas ce champ.

```vue
<script setup>
import { collection, query, where } from 'firebase/firestore'

const db = useFirestore()
const openTodos = query(collection(db, 'todos'), where('done', '==', false))
const { data: todos, pending, error } = useCollection(openTodos, {
  ssrKey: 'open-todos',
})
</script>

<template>
  <p v-if="error">Could not read todos. Check your Firestore rules.</p>
  <p v-else-if="pending">Loading todos…</p>
  <p v-else-if="!todos.length">All done!</p>
  <ul v-else>
    <li v-for="todo in todos" :key="todo.id">{{ todo.text }}</li>
  </ul>
</template>
```

Passez `done` à `true` dans la console. L’élément disparaît de la liste. Donnez à chaque requête une [clé SSR distincte](./ssr.md#Choose-an-SSR-key), en particulier lorsque vous affichez plusieurs listes issues de la même collection.

## Ajouter une tâche %{#Add-a-todo}%

Enregistrez ce formulaire dans un composant `AddTodo.vue` séparé et affichez-le à côté de la liste. Écrivez avec le SDK Firebase et laissez la liaison mettre la liste à jour. Ajouter vous-même une seconde copie dans le tableau ferait double emploi avec l’écouteur.

```vue
<script setup>
import { addDoc, collection } from 'firebase/firestore'

const todosRef = collection(useFirestore(), 'todos')
const text = ref('')
const saving = ref(false)
const message = ref('')

async function addTodo() {
  const value = text.value.trim()
  if (!value || saving.value) return
  saving.value = true
  message.value = ''
  try {
    await addDoc(todosRef, { text: value, done: false })
    text.value = ''
  } catch {
    message.value = 'Could not save this todo. Check your write permissions.'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <form @submit.prevent="addTodo">
    <label>New todo <input v-model="text" :disabled="saving" /></label>
    <button :disabled="saving || !text.trim()">Add todo</button>
    <p v-if="message" role="alert">{{ message }}</p>
  </form>
</template>
```

## Suivre un paramètre de route %{#Follow-a-route-parameter}%

Pour une page située dans `app/pages/todos/[id].vue`, utilisez une source calculée afin que la liaison suive la navigation d’une tâche à l’autre. Avec Nuxt 3, utilisez `pages/todos/[id].vue`.

```vue
<script setup>
import { doc } from 'firebase/firestore'

const route = useRoute()
const db = useFirestore()
const source = computed(() => {
  const id = route.params.id
  return typeof id === 'string' && id ? doc(db, 'todos', id) : null
})
const { data: todo, pending, error } = useDocument(source)
</script>

<template>
  <p v-if="error">Could not read this todo.</p>
  <p v-else-if="pending">Loading todo…</p>
  <h1 v-else-if="todo">{{ todo.text }}</h1>
  <p v-else>Todo not found.</p>
</template>
```

## Lire une liste Realtime Database %{#Read-a-Realtime-Database-list}%

Définissez `vuefire.config.databaseURL` avec l’URL de votre base de données. Créez `todos/first/text` avec la valeur `Buy milk`. Cette base de données est distincte de Firestore, même lorsque les deux appartiennent au même projet.

```vue
<script setup>
import { ref as dbRef } from 'firebase/database'

const db = useDatabase()
const { data: todos, pending, error } = useDatabaseList(dbRef(db, 'todos'))
</script>

<template>
  <p v-if="error">Could not read todos. Check the database URL and rules.</p>
  <p v-else-if="pending">Loading todos…</p>
  <p v-else-if="!todos.length">No todos yet.</p>
  <ul v-else>
    <li v-for="todo in todos" :key="todo.id">{{ todo.text }}</li>
  </ul>
</template>
```

La clé de chaque enfant devient son `id`. Pour un seul enregistrement, utilisez `useDatabaseObject(dbRef(db, 'todos/first'))`. Pour les écritures, importez `push`, `update` ou `remove` depuis `firebase/database`. Consultez les [exemples d’écriture Realtime Database](https://firebase.google.com/docs/database/web/read-and-write) et le [guide des données de VueFire](/fr/guide/realtime-data.md).
