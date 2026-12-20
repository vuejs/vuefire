---
description: Installez VueFire dans une application Vue, enregistrez Firebase et affichez une liste de tâches en direct depuis Firestore ou Realtime Database.
---

# Premiers pas avec Vue %{#Getting-Started-with-Vue}%

Ce guide connecte une application Vue à Firebase et affiche une liste de tâches. **Vous utilisez Nuxt ?** Suivez plutôt le [guide d’installation pour Nuxt](/fr/nuxt/getting-started.md). Le module Nuxt enregistre VueFire pour vous.

Pour essayer les exemples sans projet Firebase réel, [démarrez les émulateurs locaux](/fr/cookbook/prototyping.md).

## Installation %{#Installation}%

Installez VueFire et le SDK JS modulaire de Firebase dans votre projet Vue. VueFire prend en charge Vue 2.7 et Vue 3.2+ avec Firebase 9 à 13.

<!-- stable -->
::: code-group Gestionnaires de paquets

```sh [pnpm]
pnpm i vuefire firebase
```

```sh [yarn]
yarn add vuefire firebase
```

```sh [npm]
npm i vuefire firebase
```

:::
<!-- end -->

<!-- next -->
Pour essayer **VueFire 3.4 (version à venir)**, exécutez ces commandes avec Node.js 24 et pnpm dans une copie locale du [dépôt VueFire](https://github.com/vuejs/vuefire).

```sh
pnpm install --frozen-lockfile
pnpm run build
pnpm pack
```

Dans votre projet Vue, remplacez le chemin de l’exemple par celui de l’archive générée.

```sh
npm install firebase ./vuefire.tgz
```
<!-- end -->

## Utilisation %{#Usage}%

### Configuration %{#Setup}%

[Enregistrez une application web dans votre projet Firebase](https://firebase.google.com/docs/web/setup#register-app). Copiez son objet de configuration Firebase dans `src/firebase.js`, à la place des valeurs d’exemple ci-dessous.

```js
// src/firebase.js
import { initializeApp } from 'firebase/app'

export const firebaseApp = initializeApp({
  apiKey: '...',
  authDomain: '...',
  projectId: '...',
  appId: '...',
})
```

Avec Vue 3, enregistrez VueFire avant de monter votre application. Si vous utilisez Vue 2.7, suivez plutôt la [configuration pour Vue 2](#Vue-2).

```js{3,4,7}
// src/main.js
import { createApp } from 'vue'
import { VueFire } from 'vuefire'
import { firebaseApp } from './firebase'
import App from './App.vue'

createApp(App).use(VueFire, { firebaseApp }).mount('#app')
```

Vous pouvez maintenant appeler `useFirestore()` ou `useDatabase()` dans vos composants. N’ajoutez les modules [d’authentification](./auth.md) ou [App Check](./app-check.md) que si votre application en a besoin.

#### Vue 2 %{#Vue-2}%

Installez `vue-demi` directement puisque votre application l’importe. Si votre gestionnaire de paquets ignore les scripts d’installation, exécutez ensuite `npx vue-demi-switch 2.7`.

::: code-group

```sh [pnpm]
pnpm add vue-demi
```

```sh [yarn]
yarn add vue-demi
```

```sh [npm]
npm install vue-demi
```

:::

Avec Vue 2.7, utilisez `createApp()` de `vue-demi` et appelez `VueFire` directement sur l’application renvoyée. Dans Vue 2, `app.use()` délègue au `Vue.use()` global et perd le contexte d’injection propre à l’application. Une application Firebase nommée peut alors se rabattre sur l’application par défaut.

```ts{1,7-8}
import { createApp, h } from 'vue-demi'
import { VueFire } from 'vuefire'
import App from './App.vue'
import { firebaseApp } from './firebase'

// Vue 2 rend les valeurs fournies disponibles aux enfants de la racine.
const app = createApp({ render: () => h(App) })
VueFire(app, { firebaseApp })
app.mount('#app')
```

### Composition API %{#Composition-API}%

#### Collections et listes %{#Collections-Lists}%

Choisissez [Cloud Firestore ou Realtime Database](https://firebase.google.com/docs/database/rtdb-vs-firestore). VueFire prend en charge les deux. Utilisez les boutons au-dessus du code pour changer d’exemple.

- **Firestore** <FirestoreLogo height="24" style="display: inline; fill: currentColor;" /> — [Créez une base de données](https://firebase.google.com/docs/firestore/quickstart), puis ajoutez à la collection `todos` un document avec un champ de type chaîne nommé `text` et la valeur `Buy milk`.
- **Realtime Database** <RtdbLogo width="24" style="display: inline; fill: currentColor;" /> — [Créez une base de données](https://firebase.google.com/docs/database/web/start), ajoutez son `databaseURL` dans `src/firebase.js` et donnez à `todos/first/text` la valeur `Buy milk`.

Vérifiez que votre application a le droit de lire `todos`. Remplacez le contenu de `src/App.vue` par l’exemple correspondant à votre base de données.

<FirebaseExample>

```vue
<script setup>
import { ref as dbRef } from 'firebase/database'
import { useDatabase, useDatabaseList } from 'vuefire'

const db = useDatabase()
const { data: todos, pending, error } = useDatabaseList(dbRef(db, 'todos'))
</script>

<template>
  <p v-if="error">
    Could not load todos. Check your connection and database read permissions.
  </p>
  <p v-else-if="pending">Loading todos…</p>
  <p v-else-if="!todos.length">No todos yet.</p>
  <ul v-else>
    <li v-for="todo in todos" :key="todo.id">{{ todo.text }}</li>
  </ul>
</template>
```

<!--@include: ../../../README.md#firestore-todos-->

</FirebaseExample>

Lancez votre application. Vous devriez voir **Buy milk**. Remplacez le texte par **Buy oat milk** dans la console Firebase et regardez la liste se mettre à jour sans recharger la page.

Si la liste reste vide, [vérifiez la source de données et les autorisations](./troubleshooting.md). Ensuite, [écrivez une tâche](./writing-data.md) ou [filtrez la liste](./querying.md).

Les deux composables renvoient une ref de tableau en lecture seule. VueFire gère l’abonnement et arrête l’écoute lorsque le composant est démonté. Utilisez le SDK Firebase pour écrire des données.

- [Documentation Firestore](https://firebase.google.com/docs/firestore/manage-data/add-data)
- [Documentation Realtime Database](https://firebase.google.com/docs/database/web/read-and-write)

#### Documents et objets %{#Documents-Objects}%

De la même façon, vous pouvez récupérer un document (Firestore) ou un objet (Realtime Database) réactif avec le composable `useDocument()`/`useDatabaseObject()` :

<FirebaseExample>

```vue
<script setup>
import { useDatabase, useDatabaseObject } from 'vuefire'
import { ref as dbRef } from 'firebase/database'

const settings = useDatabaseObject(dbRef(useDatabase(), 'settings/some_id'))
</script>
```

```vue
<script setup>
import { useDocument, useFirestore } from 'vuefire'
import { doc } from 'firebase/firestore'

const settings = useDocument(doc(useFirestore(), 'settings', 'some_id'))
</script>
```

</FirebaseExample>

La ref `settings` se met à jour lorsque le document ou l’objet change.

Pour modifier les données, utilisez l’API Firebase (par exemple `setDoc()`, `updateDoc()`, `set()`, etc.) :

- [Documentation Firestore](https://firebase.google.com/docs/firestore/manage-data/add-data)
- [Documentation Realtime Database](https://firebase.google.com/docs/database/web/read-and-write)

### Options API %{#Options-API}%

<!-- stable -->
Avec VueFire 3.3.0, les exemples Options API ci-dessous nécessitent Vue 3.3 ou une version ultérieure. Sous Vue 2.7 ou Vue 3.2, utilisez la [Composition API](#Composition-API) pour les liaisons de données.
<!-- end -->

<!-- next -->
**VueFire 3.4 (à paraître)**

Les exemples de configuration de l’Options API ci-dessous utilisent Vue 3. Avec [Vue 2.7](./getting-started.md#Vue-2), importez `createApp` depuis `vue-demi` et passez les modules de base de données à `VueFire(app, options)`.
<!-- end -->

Si vous préférez l’[Options API](./options-api-realtime-data.md), ajoutez le module correspondant à votre base de données lorsque vous enregistrez VueFire.

<FirebaseExample>

```js{2,9}
import { createApp } from 'vue'
import { VueFire, VueFireDatabaseOptionsAPI } from 'vuefire'
import { firebaseApp } from './firebase'
import App from './App.vue'

const app = createApp(App)
app.use(VueFire, {
  firebaseApp,
  modules: [VueFireDatabaseOptionsAPI()],
})
app.mount('#app')
```

```js{2,9}
import { createApp } from 'vue'
import { VueFire, VueFireFirestoreOptionsAPI } from 'vuefire'
import { firebaseApp } from './firebase'
import App from './App.vue'

const app = createApp(App)
app.use(VueFire, {
  firebaseApp,
  modules: [VueFireFirestoreOptionsAPI()],
})
app.mount('#app')
```

</FirebaseExample>

### Quelle API choisir ? %{#Which-API-should-I-use-}%

Nous recommandons la Composition API pour les nouveaux projets. Elle fonctionne bien avec TypeScript et ne nécessite aucun module VueFire supplémentaire. Poursuivez avec [Données en temps réel](./realtime-data.md) pour apprendre à lier des requêtes et à réagir aux changements de la source de données.
