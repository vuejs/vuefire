---
description: Migrez vos liaisons VueFire 2 vers VueFire 3 et adaptez vos composants Vue existants au SDK Firebase modulaire.
---

# Passer à VueFire v3 %{#Upgrading-to-VueFire-v3}%

VueFire 3 utilise le SDK modulaire de Firebase. Sous Vue 2.7, installez [`vue-demi` comme dépendance directe](../guide/getting-started.md#Vue-2) et enregistrez VueFire sur l’application. Placez les liaisons dans un composant enfant pour qu’il puisse recevoir l’application Firebase par injection.

```ts
import { createApp, h } from 'vue-demi'
import { VueFire } from 'vuefire'
import App from './App.vue'
import { firebaseApp } from './firebase'

const app = createApp({ render: () => h(App) })
VueFire(app, { firebaseApp })
app.mount('#app')
```

<!-- stable -->
Avec VueFire 3.3.0, les exemples Options API ci-dessous nécessitent Vue 3.3 ou une version ultérieure. Sous Vue 2.7 ou Vue 3.2, utilisez la [Composition API](../guide/getting-started.md#Composition-API) pour les liaisons de données.
<!-- end -->

<!-- next -->
**VueFire 3.4 (à paraître)**

Les exemples de configuration de l’Options API ci-dessous utilisent Vue 3. Avec [Vue 2.7](../guide/getting-started.md#Vue-2), importez `createApp` depuis `vue-demi` et passez les modules de base de données à `VueFire(app, options)`.
<!-- end -->

Voici donc les prérequis pour passer à VueFire v3 :

- Vue 2.7 ou Vue 3.2+
- Utiliser le SDK Firebase v9 ou une version supérieure

## Recommandations générales %{#General-recommendations}%

VueFire 3 introduit une Composition API plus souple et plus puissante que l’Options API. Il conserve toutefois l’Options API existante aussi proche que possible de celle de la v2. En interne, elle est implémentée comme une surcouche de la Composition API.

Lors du passage à VueFire 3, remplacez `$rtdbBind()` et `$rtdbUnbind()` par `$databaseBind()` et `$databaseUnbind()`.

## Obsolescences %{#Deprecations}%

`firestorePlugin` et `rtdbPlugin` sont désormais obsolètes au profit des _modules_. Ils restent disponibles, mais seront supprimés dans la prochaine version majeure. Utilisez plutôt `VueFire`, `VueFireFirestoreOptionsAPI` et `VueFireDatabaseOptionsAPI` :

```ts
import { createApp } from 'vue'
import {
  VueFire,
  VueFireFirestoreOptionsAPI,
  VueFireDatabaseOptionsAPI,
} from 'vuefire'
import { firebaseApp } from './firebase'

const app = createApp({})
app.use(VueFire, {
  firebaseApp,
  modules: [
    VueFireFirestoreOptionsAPI(),
    VueFireDatabaseOptionsAPI(),
  ],
})
```

## Changements incompatibles %{#Breaking-changes}%

### Suppression de l’option `serialize` pour Firestore %{#Removal-of-serialize-option-for-Firestore}%

Firestore propose un équivalent natif de l’option `serialize` : le [Firestore Data Converter](https://firebase.google.com/docs/firestore/query-data/get-data#custom_objects). Vous pouvez l’utiliser pour convertir vos données en instance de classe. C’est la méthode recommandée pour utiliser Firestore avec VueFire **et obtenir un typage sûr**.

Pour les liaisons de l’**Options API**, remplacez `serialize` par l’option `converter` de `VueFireFirestoreOptionsAPI()`. Pour définir une valeur par défaut commune à la Composition API et à l’Options API, utilisez [`globalFirestoreOptions.converter`](../guide/global-options.md).

```ts
import { createApp } from 'vue'
import {
  VueFire,
  VueFireFirestoreOptionsAPI,
  firestoreDefaultConverter,
} from 'vuefire'
import { firebaseApp } from './firebase'

const app = createApp({})
app.use(VueFire, {
  firebaseApp,
  modules: [
    VueFireFirestoreOptionsAPI({
      converter: {
        toFirestore: firestoreDefaultConverter.toFirestore,
        fromFirestore(snapshot, options) {
          const data = firestoreDefaultConverter.fromFirestore(snapshot, options)
          if (data) data.label = data.text ?? snapshot.id
          return data
        },
      },
    }),
  ],
})
```

Comme son prédécesseur `serialize`, le converter par défaut ajoute la propriété `id` à vos données. Un converter personnalisé le remplace : importez donc `firestoreDefaultConverter` et réutilisez-le pour conserver l’`id`.

Si vous l’utilisiez localement lors de l’appel à `$bind()`, utilisez désormais la méthode `.withConverter()` sur votre source de données. Vous pouvez réutiliser le converter par défaut et l’étendre :

```ts
import { collection, type FirestoreDataConverter } from 'firebase/firestore'
import { firestoreDefaultConverter } from 'vuefire'

class User {
  readonly id!: string
  name: string

  constructor(id: string, name: string) {
    Object.defineProperty(this, 'id', { value: id, enumerable: false })
    this.name = name
  }
}

const userConverter: FirestoreDataConverter<User> = {
  toFirestore: ({ id, ...fields }) => fields,
  fromFirestore(snapshot, options) {
    const data = firestoreDefaultConverter.fromFirestore(snapshot, options)
    return new User(snapshot.id, data?.name ?? '')
  },
}

const usersRef = collection(db, 'users').withConverter(userConverter)
```

### `$bind` renommé en `$firestoreBind` %{#Rename-bind-to-firestoreBind}%

La méthode `$bind` s’appelle désormais `$firestoreBind`, pour éviter les conflits avec d’autres bibliothèques. De même, `$unbind` s’appelle désormais `$firestoreUnbind`.

### `$rtdbBind` renommé en `$databaseBind` %{#Rename-rtdbBind-to-databaseBind}%

La méthode `$rtdbBind` s’appelle désormais `$databaseBind`, pour un nommage cohérent avec le SDK Firebase. De même, `$rtdbUnbind` s’appelle désormais `$databaseUnbind`.

### Nouvelles valeurs par défaut de `reset` et `wait` %{#Default-changes-to-reset-and-wait}%

La valeur par défaut de `reset` est désormais `false` et celle de `wait` est désormais `true`. Il faut y voir une amélioration : il devient plus simple de charger de nouveaux _documents_ ou de nouvelles _collections_ sans affecter la vue pendant que les données sont récupérées pour la première fois depuis Firebase. Si vous souhaitez retrouver l’ancien comportement, vous pouvez imposer ces paramètres globalement :

```ts
app.use(VueFire, {
  firebaseApp,
  modules: [
    VueFireFirestoreOptionsAPI({
      // même comportement que vuefire v2
      reset: true,
      wait: false,
    }),
    VueFireDatabaseOptionsAPI({
      // même comportement que vuefire v2
      reset: true,
      wait: false,
    }),
  ]
})
```

## Vuexfire %{#Vuexfire}%

::: tip Astuce
Si vous utilisez [Pinia](https://pinia.vuejs.org/), consultez plutôt le [guide Pinia](./subscriptions-external.md#Pinia).
:::

Depuis VueFire 3, Vuexfire n’a pas d’équivalent exact. En effet, Pinia est devenu la nouvelle solution de store de référence pour Vue.

Vous trouverez [ici](./vuex.md) un guide pour utiliser VueFire avec Vuex.
