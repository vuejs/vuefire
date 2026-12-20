---
description: Déclarez des liaisons Firebase dans les composants Vue avec l’Options API, ou liez et déliez une source depuis une méthode.
---

# Données en temps réel avec l’Options API %{#Options-API-Realtime-Data}%

Avec l’Options API, déclarez une source fixe dans `firebase` ou `firestore`, ou liez-la depuis une méthode lorsque la source change. Les deux approches gardent les données du composant synchronisées jusqu’à son démontage. Utilisez le [SDK Firebase pour écrire les modifications](./writing-data.md).

## Configuration %{#Setup}%

<!-- stable -->
Avec VueFire 3.3.0, les exemples Options API ci-dessous nécessitent Vue 3.3 ou une version ultérieure. Sous Vue 2.7 ou Vue 3.2, utilisez la [Composition API](./getting-started.md#Composition-API) pour les liaisons de données.
<!-- end -->

<!-- next -->
**VueFire 3.4 (à paraître)**

Les exemples de configuration de l’Options API ci-dessous utilisent Vue 3. Avec [Vue 2.7](./getting-started.md#Vue-2), importez `createApp` depuis `vue-demi` et passez les modules de base de données à `VueFire(app, options)`.
<!-- end -->

Ajoutez au [plugin Vue](./getting-started.md#Setup) le module de chaque base de données que vous utilisez. Cet exemple Vue 3 active les deux.

```js
import { createApp } from 'vue'
import { VueFire, VueFireDatabaseOptionsAPI, VueFireFirestoreOptionsAPI } from 'vuefire'
import { firebaseApp } from './firebase'
import App from './App.vue'

const app = createApp(App)
app.use(VueFire, {
  firebaseApp,
  modules: [VueFireDatabaseOptionsAPI(), VueFireFirestoreOptionsAPI()],
})
app.mount('#app')
```

Les options passées à ces modules s’appliquent aux liaisons de l’Options API. Consultez les [options globales](./global-options.md) pour les valeurs par défaut partagées avec la Composition API.

## Liaison déclarative %{#Declarative-binding}%

Déclarez une propriété correspondante dans `data()`. Initialisez les listes avec des tableaux vides et les enregistrements uniques avec `null`.

<FirebaseExample>

```vue
<script>
import { getDatabase, ref as dbRef } from 'firebase/database'
import { firebaseApp } from './firebase'

export default {
  data: () => ({ todos: [] }),
  firebase: {
    todos: dbRef(getDatabase(firebaseApp), 'todos'),
  },
}
</script>

<template>
  <p>{{ todos.length }} todos</p>
</template>
```

```vue
<script>
import { collection, getFirestore } from 'firebase/firestore'
import { firebaseApp } from './firebase'

export default {
  data: () => ({ todos: [] }),
  firestore: {
    todos: collection(getFirestore(firebaseApp), 'todos'),
  },
}
</script>

<template>
  <p>{{ todos.length }} todos</p>
</template>
```

</FirebaseExample>

## Liaison programmatique %{#Programmatic-binding}%

Pour un ID qui change, surveillez une prop et liez la nouvelle source. Les méthodes de liaison renvoient une promesse pour la lecture initiale. Lier à nouveau la même propriété supprime l’ancien abonnement.

<FirebaseExample>

```js
import { getDatabase, ref as dbRef } from 'firebase/database'
import { firebaseApp } from './firebase'

export default {
  props: { id: { type: String, required: true } },
  data: () => ({ todo: null }),
  watch: {
    id: {
      immediate: true,
      handler(id) {
        const source = dbRef(getDatabase(firebaseApp), 'todos/' + id)
        return this.$databaseBind('todo', source)
      },
    },
  },
}
```

```js
import { doc, getFirestore } from 'firebase/firestore'
import { firebaseApp } from './firebase'

export default {
  props: { id: { type: String, required: true } },
  data: () => ({ todo: null }),
  watch: {
    id: {
      immediate: true,
      handler(id) {
        const source = doc(getFirestore(firebaseApp), 'todos', id)
        return this.$firestoreBind('todo', source)
      },
    },
  },
}
```

</FirebaseExample>

## Délier et se désabonner des changements %{#Unbinding-Unsubscribing-to-changes}%

VueFire délie automatiquement, chaque fois que c’est nécessaire, toute référence liée dans un composant. Vous pouvez cependant vouloir le faire vous-même, pour cesser d’afficher les mises à jour d’un document ou d’une collection, ou parce que l’utilisateur s’est déconnecté et n’a plus les autorisations nécessaires.

<FirebaseExample>

```js
// se désabonner des mises à jour de Database
this.$databaseUnbind('user')
this.$databaseUnbind('documents')
```

```js
// se désabonner des mises à jour de Firestore
this.$firestoreUnbind('user')
this.$firestoreUnbind('documents')
```

</FirebaseExample>

Les appels suivants sont des alternatives. Rétablissez la liaison de la propriété avant chaque nouvel essai, car le premier appel la supprime.

Par défaut, VueFire **ne réinitialise pas** une propriété liée, mais vous pouvez personnaliser ce comportement en passant un deuxième argument à `$databaseUnbind()` ou `$firestoreUnbind()` :

<FirebaseExample>

```js
// comportement par défaut : la propriété reste inchangée après la déliaison
this.$databaseUnbind('user')
// équivaut à
this.$databaseUnbind('user', false)
// Ensuite, this.user conserve sa valeur, par exemple { name: 'Eduardo' }

// si vous passez `true` comme deuxième paramètre, la propriété est réinitialisée à une valeur standard
// pour les références liées comme primitives ou objets, cette valeur standard est `null`
this.$databaseUnbind('user', true)
// Ensuite, this.user === null.

// pour les références liées comme tableaux, cette valeur standard est un tableau vide
this.$databaseUnbind('documents', true)
// this.documents === []

// vous pouvez préciser la valeur de réinitialisation avec une fonction au lieu de `true`
this.$databaseUnbind('user', () => ({ name: 'unregistered' }))
// this.user === { name: 'unregistered' }

```

```js
// Par défaut, la propriété conserve sa valeur actuelle.
this.$firestoreUnbind('user')
this.$firestoreUnbind('user', false)
// this.user === { name: 'Eduardo' }

// Passez true pour réinitialiser un document à null.
this.$firestoreUnbind('user', true)
// this.user === null

// syntaxe avec fonction pour personnaliser la valeur
this.$firestoreUnbind('user', () => ({ name: 'unregistered' }))
// this.user === { name: 'unregistered' }

// Passez true pour réinitialiser une collection à un tableau vide.
this.$firestoreUnbind('documents', true)
// this.documents === []
```

</FirebaseExample>

Vous pouvez aussi personnaliser ce comportement au moment de la _liaison_ avec l’option `reset` :

<FirebaseExample>

```js
// avec une valeur booléenne pour reset
await this.$databaseBind('user', userRef)
this.$databaseBind('user', otherUserRef, { reset: true })
// tant que l'utilisateur n'a pas été récupéré une première fois, vous aurez
// this.user === null
```

```js
// avec une valeur booléenne pour reset
await this.$firestoreBind('user', userRef)
this.$firestoreBind('user', otherUserRef, { reset: true })
// tant que l'utilisateur n'a pas été récupéré une première fois, vous aurez
// this.user === null
```

</FirebaseExample>

Vous pouvez également modifier ce comportement de façon globale lorsque vous ajoutez le module Options API :

<FirebaseExample>

```ts
VueFireDatabaseOptionsAPI({
  reset: true,
})
```

```ts
VueFireFirestoreOptionsAPI({
  reset: true,
})
```

</FirebaseExample>
