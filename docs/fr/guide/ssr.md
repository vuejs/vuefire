---
description: Effectuez le rendu des données Firebase côté serveur dans Vue, attendez les liaisons en cours et hydratez le client avec l’état initial.
---

# Rendu côté serveur (SSR) %{#Server-Side-Rendering-SSR-}%

::: tip Astuce
Vous utilisez Nuxt ? Le [guide SSR pour Nuxt](/fr/nuxt/ssr.md) traite de l’hydratation automatique, des clés de requête et des pages réservées aux utilisateurs connectés. L’intégration manuelle ci-dessous concerne les autres configurations Vue.
:::

## Isolation des requêtes dans VueFire 3.3 %{#Request-isolation-in-VueFire-3-3}%

Créez une application Vue pour chaque requête. Une application Firebase peut être partagée, mais chaque application Vue possède ses propres lectures en cours, son état initial et son utilisateur courant. Installez VueFire avant d’enregistrer des liaisons. Ne stockez pas les données de la requête dans des refs au niveau du module.

Pour les intégrations manuelles, appelez `useSSRInitialState(undefined, firebaseApp, app)` avant le rendu. Sérialisez l’état rempli avec le sérialiseur sécurisé de votre framework. Côté client, passez l’état restauré à `useSSRInitialState(state, firebaseApp, app)` avant le montage. Pour les liaisons de composants, VueFire enregistre le hook de prefetch. Pour les autres liaisons, [attendez les lectures en cours](#Usage-outside-of-components).

## SSR avec Vitesse %{#SSR-with-Vitesse}%

Vue attend les liaisons des composants pendant le rendu côté serveur. Les deux exemples lisent un document de quiz et laissent VueFire enregistrer le hook de prefetch.

<FirebaseExample>

```vue
<script setup>
import { ref as dbRef } from 'firebase/database'
import { useDatabaseObject, useDatabase } from 'vuefire'

const db = useDatabase()
const quizId = 'first'
const quizResults = useDatabaseObject(dbRef(db, 'quizzes/' + quizId))
</script>
```

```vue
<script setup>
import { doc } from 'firebase/firestore'
import { useDocument, useFirestore } from 'vuefire'

const db = useFirestore()
const quizId = 'first'
const quizResults = useDocument(doc(db, 'quizzes', quizId))
</script>
```

</FirebaseExample>

Il vous suffit d’échapper et de sérialiser les données vers le client, puis de gérer l’hydratation de l’état. Cela dépend de l’outil que vous utilisez pour le SSR, mais devrait ressembler à cet exemple qui utilise [le template Vitesse](https://github.com/antfu/vitesse) :

Ajoutez un fichier `src/modules/vuefire.ts` (ou `.js`) :

```ts
// src/modules/vuefire.ts
import { initializeApp } from 'firebase/app'
import { VueFire, useSSRInitialState } from 'vuefire'
import type { UserModule } from '~/types'

export const install: UserModule = ({ isClient, initialState, app }) => {
  const firebaseApp = initializeApp({
    // votre configuration
  })

  app.use(VueFire, { firebaseApp })

  if (isClient) {
    // réutiliser l'état initial côté client
    useSSRInitialState(initialState.vuefire, firebaseApp, app)
  } else {
    // côté serveur, on s'assure que toutes les données sont récupérées dans cet objet
    initialState.vuefire = useSSRInitialState(
      // laisser `useSSRInitialState` créer l'objet initial pour nous
      undefined,
      firebaseApp,
      app,
    )
  }
}
```

VueFire utilise l’application Vue courante dans le setup des composants et à l’intérieur de `app.runWithContext()`. En dehors de ces contextes, passez l’application Vue de la requête à `useSSRInitialState(state, firebaseApp, app)` et à `await usePendingPromises(firebaseApp, app)`. Les appels existants qui ne passent que l’application Firebase fonctionnent toujours après une seule installation de VueFire, dans les environnements d’exécution qui disposent de `WeakRef`. Côté serveur, dès que plusieurs applications Vue partagent cette application Firebase, VueFire exige une application explicite ou un contexte Vue pour éviter de mélanger les requêtes. Dans le navigateur, ces appels utilisent l’application installée le plus récemment.

Notez que, par défaut, vite-ssg (utilisé par Vitesse) sérialise l’état avec `JSON.stringify()`. C’est plus rapide, mais cela ne prend pas en charge les types de valeurs Firestore comme `Timestamp`, `GeoPoint`, `Bytes`, `VectorValue` et les valeurs BSON de Firebase 13, et cela expose aussi votre application à certaines attaques **si vos données proviennent de l’utilisateur**. Vous pouvez utiliser une fonction `transformState` personnalisée pour gérer ce cas :

```ts{6-9,18-22}
// src/main.ts
// https://github.com/Rich-Harris/devalue#usage
import * as devalue from 'devalue'
import { ViteSSG } from 'vite-ssg'
import App from './App.vue'
import {
  devalueCustomParsers,
  devalueCustomStringifiers,
} from 'vuefire'

export const createApp = ViteSSG(
  App,
  { routes },
  ({ app, router, initialState }) => {
    // ...
  },
  {
    transformState(state) {
      return import.meta.env.SSR
        ? devalue.stringify(state, devalueCustomStringifiers)
        : devalue.parse(state, devalueCustomParsers)
    },
  }
)
```

::: tip Astuce
Dans les projets Nuxt, le [plugin `nuxt-vuefire`](../nuxt/ssr.md) s’en charge sans configuration supplémentaire.
:::

La sécurité web est un vaste sujet que nous ne pouvons pas couvrir ici. Nous vous recommandons ces ressources pour approfondir :

- [Sérialisation de l’état dans vite-ssg](https://github.com/antfu/vite-ssg#state-serialization)
- [Bonnes pratiques SSR pour Vue.js](https://vuejs.org/guide/best-practices/security.html#server-side-rendering-ssr)

## Réduire la taille du bundle client Firestore %{#Smaller-Firestore-client-bundles}%

<!-- stable -->
Avec VueFire 3.3, conservez la sérialisation ci-dessus.
<!-- end -->

<!-- next -->
**À partir de VueFire 3.4 (pas encore publiée)**, si vous utilisez les fonctions de `devalue`, ajoutez `VueFireVite()` aux plugins de `vite.config.ts`. Vite élimine les exports Firestore inutilisés du bundle client de production. Si les exports du SDK sont incertains, VueFire conserve la méthode de recherche actuelle.

```ts
import { defineConfig } from 'vite'
import { VueFireVite } from 'vuefire/vite'

export default defineConfig({
  plugins: [VueFireVite()],
})
```

Avec `nuxt-vuefire` 1.3 (pas encore publiée) et VueFire 3.4, Nuxt ajoute automatiquement le plugin si les données Firestore sont activées dans le payload.
<!-- end -->

## Clés SSR manuelles %{#Manual-SSR-keys}%

VueFire déduit automatiquement, quand c’est possible, une clé SSR à partir du chemin du document ou de la collection. Dans certains cas, **vous devez donc fournir un `ssrKey` manuellement** :

- Lorsque vous utilisez des requêtes. Une requête Firestore n’a pas de chemin, et une requête Realtime Database partage son chemin avec toutes les autres requêtes sur les mêmes données.
- Lorsque vous liez plusieurs fois le même document

Dans ces cas, passez le `ssrKey` comme deuxième argument à `useDocument()`, `useCollection()`, etc. :

<FirebaseExample>

```ts
useDatabaseList(queryRef, { ssrKey: 'my-quiz' })
```

```ts
useCollection(queryRef, { ssrKey: 'my-quiz' })
```

</FirebaseExample>

Pour un même service Firebase et une même requête SSR, donnez un `ssrKey` distinct à chaque source de données. Par exemple, utilisez `open-quizzes` et `closed-quizzes` pour deux requêtes filtrées. Reprenez les mêmes clés côté client. Si les deux requêtes partagent une clé, les deux liaisons peuvent recevoir le même résultat à l’hydratation. Une erreur de permission peut aussi effacer la valeur partagée.

<!-- next -->
**À partir de VueFire 3.4 (pas encore publiée)**, VueFire vous avertit en développement si, parmi les lectures SSR en attente, il détecte que des sources différentes utilisent la même clé dans Firestore ou dans Realtime Database.
<!-- end -->

## Utilisation en dehors des composants %{#Usage-outside-of-components}%

Si un store [Pinia](https://pinia.vuejs.org) gère la liaison, exposez une fonction qui renvoie sa promesse actuelle. Chaque composant qui affiche le quiz peut alors attendre la même lecture. `usePendingPromises()` vide la liste des lectures en attente pour la requête, ce qui risque de déclencher trop tôt le rendu du second composant.

```js
// stores/quiz.js
import { defineStore } from 'pinia'
import { doc } from 'firebase/firestore'
import { useDocument, useFirestore } from 'vuefire'

export const useQuizStore = defineStore('quiz', () => {
  const { data: quiz, promise } = useDocument(doc(useFirestore(), 'quizzes', 'first'))
  return { quiz, waitForQuiz: () => promise.value }
})
```

```vue
<script setup>
import { onServerPrefetch } from 'vue'
import { useQuizStore } from '~/stores/quiz'

const quizStore = useQuizStore()
onServerPrefetch(() => quizStore.waitForQuiz())
</script>
```

L’approche recommandée consiste à utiliser `onServerPrefetch()`, mais vous pouvez aussi [utiliser `<Suspense>`](https://vuejs.org/guide/built-ins/suspense.html#suspense) pour pouvoir utiliser `await` dans `setup()` :

```vue
<script setup>
import { useQuizStore } from '~/stores/quiz'

const quizStore = useQuizStore()
await quizStore.waitForQuiz()
</script>
```
