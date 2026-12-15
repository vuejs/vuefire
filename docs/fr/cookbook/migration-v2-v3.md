---
description: Migrez vos liaisons VueFire 2 vers VueFire 3 et adaptez vos composants Vue existants au SDK Firebase modulaire.
---

# Passer à VueFire v3

VueFire v2 et VueFire v3 ont beaucoup en commun, mais une avancée majeure de l’écosystème Vue.js est apparue entre les deux : la Composition API. De plus, le SDK Firebase lui-même a beaucoup évolué. VueFire v3 repose sur la Composition API pour offrir une manière idiomatique d’utiliser Firebase avec Vue.js, qui fonctionne avec **Vue 2 comme avec Vue 3**. Autrement dit, si vous êtes encore sur Vue 2, vous pouvez passer à VueFire v3 et utiliser la Composition API ou l’Options API, à condition d’**utiliser Vue 2.7**. VueFire v3 s’appuie aussi sur le nouveau SDK Firebase v9, dont l’API modulaire réduit considérablement la taille finale de votre application.

Voici donc les prérequis pour passer à VueFire v3 :

- Utiliser Vue 2.7 ou une version supérieure
- Utiliser le SDK Firebase v9 ou une version supérieure

## Recommandations générales %{#General-recommendations}%

VueFire 3 introduit une Composition API plus souple et plus puissante que l’Options API. Il conserve toutefois l’Options API existante aussi proche que possible de celle de la v2. En interne, elle est implémentée comme une surcouche de la Composition API.

Les termes qui commençaient par _rtdb_ sont désormais préfixés par _database_, comme dans le SDK Firebase. Par exemple, `rtdbBindAsArray` devient `databaseBindAsArray`. Les noms commençant par _rtdb_ restent disponibles, mais sont marqués comme obsolètes.

## Obsolescences %{#Deprecations}%

`firestorePlugin` et `rtdbPlugin` sont désormais obsolètes au profit des _modules_. Ils restent disponibles, mais seront supprimés dans la prochaine version majeure. Utilisez plutôt `VueFire`, `VueFireFirestoreOptionsAPI` et `VueFireDatabaseOptionsAPI` :

```ts
 const app = createApp({})

 // pour firestore
app.use(firestorePlugin, options) // [!code --]
app.use(VueFire, { modules: [VueFireFirestoreOptionsAPI(options)] }) // [!code ++]

 // pour database
app.use(rtdbPlugin, options) // [!code --]
app.use(VueFire, { modules: [VueFireDatabaseOptionsAPI(options)] }) // [!code ++]
```

## Changements incompatibles %{#Breaking-changes}%

### Suppression de l’option `serialize` pour Firestore %{#Removal-of-serialize-option-for-Firestore}%

Firestore propose un équivalent natif de l’option `serialize` : le [Firestore Data Converter](https://firebase.google.com/docs/firestore/query-data/get-data#custom_objects). Vous pouvez l’utiliser pour convertir vos données en instance de classe. C’est la méthode recommandée pour utiliser Firestore avec VueFire **et obtenir un typage sûr**.

VueFire prend en charge une **option globale `converter`**, équivalente à l’ancienne option globale `serialize`. Notez que, comme avec son prédécesseur `serialize`, VueFire utilise un converter par défaut qui ajoute la propriété `id` à vos données. Vous pouvez l’importer pour l’utiliser :

```ts
import { firestorePlugin } from 'vuefire'
import { createApp } from 'vue'

const app = createApp(App)
app.use(firestorePlugin, {
  converter: {
    toFirestore() {
      // ...
    },
    fromFirestore() {
      // ...
    }
  }
})
```

Si vous l’utilisiez localement lors de l’appel à `$bind()`, utilisez désormais la méthode `.withConverter()` sur votre source de données :

```ts
const usersRef = collection(db, 'users').withConverter({
  // vous pouvez utiliser directement le converter par défaut
  toFirestore: firestoreDefaultConverter.toFirestore,
  fromFirestore: (snapshot, options) => {
    // ou le réutiliser et l'étendre
    const data = firestoreDefaultConverter.fromFirestore(snapshot, options)
    return new User(data)
  }
})
```

Notez que vous pouvez même **réutiliser** le converter par défaut pour l’étendre :

```ts
import { firestoreDefaultConverter } from 'vuefire'

const usersRef = collection(db, 'users').withConverter({
  // vous pouvez utiliser directement le converter par défaut
  toFirestore: firestoreDefaultConverter.toFirestore,
  fromFirestore: (snapshot, options) => {
    // ou le réutiliser et l'étendre
    const data = firestoreDefaultConverter.fromFirestore(snapshot, options)
    return new User(data)
  }
})
```

### `$bind` renommé en `$firestoreBind` %{#Rename-bind-to-firestoreBind}%

La méthode `$bind` s’appelle désormais `$firestoreBind`, pour éviter les conflits avec d’autres bibliothèques. De même, `$unbind` s’appelle désormais `$firestoreUnbind`.

### `$rtdbBind` renommé en `$databaseBind` %{#Rename-rtdbBind-to-databaseBind}%

La méthode `$rtdbBind` s’appelle désormais `$databaseBind`, pour un nommage cohérent avec le SDK Firebase. De même, `$rtdbUnbind` s’appelle désormais `$databaseUnbind`.

Notez que, pour des raisons de compatibilité, les méthodes `$rtdbBind` et `$rtdbUnbind` restent disponibles, mais sont marquées comme obsolètes.

### Nouvelles valeurs par défaut de `reset` et `wait` %{#Default-changes-to-reset-and-wait}%

La valeur par défaut de `reset` est désormais `false` et celle de `wait` est désormais `true`. Il faut y voir une amélioration : il devient plus simple de charger de nouveaux _documents_ ou de nouvelles _collections_ sans affecter la vue pendant que les données sont récupérées pour la première fois depuis Firebase. Si vous souhaitez retrouver l’ancien comportement, vous pouvez imposer ces paramètres globalement :

```ts
app.use(VueFire, {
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
