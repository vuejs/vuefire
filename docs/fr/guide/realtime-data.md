---
description: Liez des documents et collections Firestore ou des chemins Realtime Database à des refs Vue, changez de source et arrêtez les écouteurs.
---

# Données en temps réel %{#Realtime-Data}%

VueFire lie une source Firebase à une ref Vue. Appelez le composable pendant le setup du composant, utilisez la ref dans votre template et laissez VueFire gérer l’écouteur. [Avec Nuxt, vous pouvez utiliser les imports automatiques](/fr/nuxt/realtime-data.md). Pour les options de composant, consultez l’[Options API](./options-api-realtime-data.md).

| Source | Liste | Enregistrement unique |
| --- | --- | --- |
| Firestore | `useCollection()` | `useDocument()` |
| Realtime Database | `useDatabaseList()` | `useDatabaseObject()` |

## Données en temps réel déclaratives %{#Declarative-realtime-data}%

Commencez par [la configuration pour Vue](./getting-started.md). Ces exemples utilisent la même liste `todos`. Changez de base de données avec les icônes au-dessus du code. Les extraits suivants supposent que le `db` correspondant et les imports du SDK sont disponibles.

<FirebaseExample>

```vue
<script setup>
import { ref as dbRef } from 'firebase/database'
import { useDatabase, useDatabaseList, useDatabaseObject } from 'vuefire'

const db = useDatabase()
const todos = useDatabaseList(dbRef(db, 'todos'))
const first = useDatabaseObject(dbRef(db, 'todos/first'))
</script>

<template>
  <p>{{ todos.length }} todos</p>
  <p v-if="first">{{ first.text }}</p>
</template>
```

```vue
<script setup>
import { collection, doc } from 'firebase/firestore'
import { useCollection, useDocument, useFirestore } from 'vuefire'

const db = useFirestore()
const todos = useCollection(collection(db, 'todos'))
const first = useDocument(doc(db, 'todos', 'first'))
</script>

<template>
  <p>{{ todos.length }} todos</p>
  <p v-if="first">{{ first.text }}</p>
</template>
```

</FirebaseExample>

Ici, `first` est une clé ou un ID de document littéral, indépendant de l’ordre de la liste. Considérez les données renvoyées comme étant en lecture seule. Utilisez des [requêtes](./querying.md) pour trier ou filtrer les données et les [écritures Firebase](./writing-data.md) pour enregistrer les modifications.

### Choisir une base de données Firestore %{#Choose-a-Firestore-database}%

`useFirestore()` renvoie la base de données `(default)` de l’application Firebase configurée dans VueFire. Une chaîne de caractères désigne l’application. Ainsi, `useFirestore('shop')` renvoie la base de données par défaut de l’application `shop`.

<!-- next -->
Sur `main` (fonctionnalité prévue pour VueFire 3.5, pas encore publiée), utilisez `databaseId` pour choisir une base de données par son nom.

Pour utiliser des bases de données nommées, installez `firebase@9.23.0` ou une version ultérieure. Si vous utilisez l’émulateur Firestore, appelez `connectFirestoreEmulator()` pour chaque instance de base de données avant de lire ou d’écrire des données.

VueFire hydrate les bases de données nommées séparément. Pour une même requête SSR, les bases de données par défaut des différentes applications Firebase partagent `state.f`. Si deux applications lisent le même chemin, attribuez un `ssrKey` distinct à chaque liaison pour qu’elle reçoive la bonne valeur lors de l’hydratation. Utilisez les mêmes clés sur le serveur et dans le navigateur.

Si vous convertissez les résultats de `usePendingPromises()` en `Map`, utilisez des clés distinctes même pour les bases de données nommées. Sinon, les deux collections ci-dessous utilisent la clé `todos` et la seconde entrée écrase la première.

```js
const db = useFirestore()
const archive = useFirestore({ databaseId: 'archive' })
const todos = useCollection(collection(db, 'todos'), {
  ssrKey: 'todos:current',
})
const archivedTodos = useCollection(collection(archive, 'todos'), {
  ssrKey: 'todos:archive',
})
```

Si vous avez déjà initialisé une application Firebase nommée `shop`, appelez `useFirestore({ appName: 'shop', databaseId: 'archive' })` pour accéder à sa base de données `archive`.

Avec le rendu côté serveur (SSR), déployez ensemble le code du serveur et celui du navigateur. Si une page utilise une base de données nommée, les anciennes versions de VueFire côté client rechargent les données Firestore, y compris celles de la base par défaut.

Si vous gérez le SSR manuellement, vous pouvez filtrer la base par défaut avec `Object.keys(state.f)` avant la sérialisation. Si des clients plus anciens peuvent encore charger la page, passez ensuite `state.databases ? { ...state, f: {} } : state` à `devalue`. Le cache de ces clients reste ainsi vide. Le module Nuxt sur `main` se charge de cette étape.
<!-- end -->

<!-- next -->
### Retrouver des documents par leur ID %{#Look-up-documents-by-ID}%

Sur `main` (fonctionnalité prévue pour VueFire 3.5, pas encore publiée), `useCollectionMap()` lie une collection ou une requête Firestore sous la forme d’un objet dont les clés sont les ID des documents. Utilisez-le lorsque votre code recherche des documents par leur ID.

```vue
<script setup>
import { collection } from 'firebase/firestore'
import { useCollectionMap, useFirestore } from 'vuefire'

const todos = useCollectionMap(collection(useFirestore(), 'todos'))
</script>

<template>
  <p v-if="todos.first">{{ todos.first.text }}</p>
  <ul>
    <li v-for="(todo, id) in todos" :key="id">{{ todo.text }}</li>
  </ul>
</template>
```

Il accepte les mêmes options que `useCollection()` et propose les mêmes propriétés `pending`, `error`, `promise` et `stop`, `promise` renvoyant ici l’objet. VueFire crée un nouvel objet lorsque des documents sont ajoutés, modifiés ou supprimés. Si le converter de la collection lève une exception, la liaison renseigne `error` et cesse de se mettre à jour.

Un ID absent vaut `undefined` : vérifiez donc que le document existe avant de lire ses champs. L’objet n’a pas de prototype. Un ID comme `constructor` ne désigne jamais un membre prédéfini, et les méthodes comme `todos.hasOwnProperty()` n’existent pas. Utilisez `id in todos` pour savoir si un document est présent.

JavaScript place les indices de tableau comme `42` en premier, par ordre numérique. Les autres ID, dont `01`, suivent l’ordre de la requête. Utilisez `useCollection()` lorsque l’ordre compte.

Une requête sur un groupe de collections peut renvoyer plusieurs documents avec le même ID. L’objet ne conserve que le dernier dans l’ordre de la requête, et VueFire le signale pendant le développement. Utilisez `useCollection()` pour les conserver tous.

Avec le SSR, donnez un `ssrKey` aux requêtes, comme avec `useCollection()`. Les deux composables peuvent lier la même source sur une page. Dans les résultats de `usePendingPromises()`, les clés de ces objets se terminent par `//map`. Pour éviter les collisions, évitez le suffixe `//map` dans vos propres valeurs de `ssrKey`. Si vous fournissez une cible `target`, utilisez `shallowRef()` pour que Vue préserve les ID comme `__v_raw`.
<!-- end -->

### Changer d’abonnement %{#Switch-subscriptions}%

Passez un getter, une ref calculée ou une `shallowRef` lorsque la source peut changer. Renvoyez `null` tant qu’aucune source n’est disponible. Par exemple, [activez l’authentification](./auth.md) et écoutez les contacts de l’utilisateur connecté.

<FirebaseExample>

```js
import { useCurrentUser } from 'vuefire'

const user = useCurrentUser()
const contacts = useDatabaseList(
  () =>
    user.value ? dbRef(db, 'users/' + user.value.uid + '/contacts') : null,
  // vider les contacts de l'utilisateur précédent quand la source change
  { reset: true }
)
```

```js
import { useCurrentUser } from 'vuefire'

const user = useCurrentUser()
const contacts = useCollection(
  () =>
    user.value ? collection(db, 'users', user.value.uid, 'contacts') : null,
  // vider les contacts de l'utilisateur précédent quand la source change
  { reset: true }
)
```

</FirebaseExample>

Lorsque l’utilisateur change, VueFire arrête l’écouteur précédent. Par défaut, les données gardent leur dernière valeur jusqu’au chargement de la nouvelle source, même lorsque la source devient `null`. L’option `reset: true` les vide immédiatement, pour que les données de l’utilisateur précédent ne restent pas affichées après la déconnexion. Protégez les enregistrements eux-mêmes avec les Firebase Security Rules.

### État de l’abonnement %{#Subscription-state}%

Déstructurez la liaison pour accéder à l’état de chargement initial, aux erreurs et à la promesse de la lecture en cours.

```js
const { data: todos, pending, error, promise } = useCollection(
  collection(db, 'todos')
)
```

Utilisez `pending` et `error` dans le template avant d’afficher une liste vide. En JavaScript, attendez `promise.value` pour obtenir le résultat courant. Ces propriétés supplémentaires ne sont pas énumérables : déstructurez-les donc par leur nom. Une décomposition comme `{ ...todos }` les omet.

**À partir de VueFire 3.4**, si Firestore renvoie `permission-denied` ou `unauthenticated` et que vous liez à nouveau le même document ou la même requête dans la même instance Firestore, VueFire attend côté client la confirmation du serveur avant d’afficher les données. Hors ligne, cet abonnement reste en attente et une lecture avec `once: true` échoue. Les autres sources peuvent toujours utiliser le cache. VueFire garde le refus en mémoire uniquement et conserve le cache de Firestore. VueFire compare les chemins des documents et utilise `queryEqual()` pour les requêtes, sans tenir compte des convertisseurs de données.

Cette protection concerne les liaisons directes après réception de l’erreur par VueFire. Elle ne couvre ni les références résolues dans un autre document ni les valeurs conservées par votre application. Utilisez `reset: true` pour effacer la valeur précédente lors d’un changement de source.

### Récupérer les données une seule fois %{#Fetching-data-once}%

Pour ne récupérer les données _qu’une seule fois_, passez l’option [`once`](/api/vuefire/interfaces/UseDocumentOptions.html#once), qui détruit automatiquement l’abonnement dès que le document ou la collection a été entièrement récupéré :

<FirebaseExample>

```ts{5,8}
import { useDatabaseList, useDatabaseObject } from 'vuefire'
import { ref as dbRef } from 'firebase/database'

const todos = useDatabaseList(dbRef(db, 'todos'), {
  once: true,
})
const someTodo = useDatabaseObject(dbRef(db, 'todos/someId'), {
  once: true,
})
```

```ts{5,8}
import { useCollection, useDocument } from 'vuefire'
import { collection, doc } from 'firebase/firestore'

const todos = useCollection(collection(db, 'todos'), {
  once: true,
})
const someTodo = useDocument(doc(collection(db, 'todos'), 'someId'), {
  once: true,
})
```

</FirebaseExample>

## Sous-collections (Firestore uniquement) %{#Subcollections-Firestore-only-}%

La lecture d’un document ne lit pas ses sous-collections. Pour afficher tous les tickets avec leurs commentaires, liez `tickets` dans le composant parent et donnez à chaque ticket un composant enfant qui lie sa propre sous-collection `comments`.

```vue
<!-- TicketList.vue -->
<script setup>
import { collection } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'
import TicketComments from './TicketComments.vue'

const db = useFirestore()
const tickets = useCollection(collection(db, 'tickets'))
</script>

<template>
  <ul>
    <li v-for="ticket in tickets" :key="ticket.id">
      {{ ticket.title }}
      <TicketComments :ticket-id="ticket.id" />
    </li>
  </ul>
</template>
```

```vue
<!-- TicketComments.vue -->
<script setup>
import { collection } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

const props = defineProps({ ticketId: { type: String, required: true } })

const db = useFirestore()
const comments = useCollection(() =>
  collection(db, 'tickets', props.ticketId, 'comments')
)
</script>

<template>
  <ul>
    <li v-for="comment in comments" :key="comment.id">{{ comment.text }}</li>
  </ul>
</template>
```

Chaque composant enfant ouvre son propre écouteur et l’arrête quand il est démonté. S’il y a beaucoup de tickets, affichez `TicketComments` uniquement là où les commentaires sont visibles, par exemple derrière un `v-if`.

Avec le [SSR](./ssr.md) manuel, conservez la propriété `id` non énumérable lors de la sérialisation et de la restauration des données. `TicketComments` a besoin de `ticket.id` pendant l’hydratation. `nuxt-vuefire` le conserve automatiquement.

Si vous avez besoin de tous les commentaires en même temps, une [requête de groupe de collections](https://firebase.google.com/docs/firestore/query-data/queries#collection-group-query) lit toutes les collections nommées `comments` :

```js
import { collectionGroup } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

const db = useFirestore()
const allComments = useCollection(collectionGroup(db, 'comments'), {
  ssrKey: 'all-comments',
})
```

Les résultats ne contiennent pas l’identifiant du ticket. Enregistrez-le dans chaque commentaire, ou conservez la [`ref` du document](#Document-s-ref-Firestore-only-) et lisez `comment.ref?.parent.parent?.id`. Vos Security Rules doivent autoriser la requête avec un bloc `match /{path=**}/comments/{commentId}`, et il faut un index de groupe de collections pour la filtrer ou la trier. Seuls les chemins de la forme `tickets/{ticketId}/comments/{commentId}` garantissent que le parent est un ticket. Un commentaire à la racine n’a pas de document parent.

## Ajouts de VueFire %{#VueFire-additions}%

VueFire ajoute quelques propriétés au snapshot de données pour le rendre plus pratique à utiliser.

### L’`id` du document %{#Document-s-id}%

Par défaut, VueFire ajoute l’identifiant du document ou la clé de la base sous forme de propriété `id` non énumérable. La décomposition par spread omet cette nouvelle propriété. Si l’objet stocké possède déjà un `id` énumérable, VueFire en remplace la valeur et le spread le conserve. Pour les valeurs primitives de Realtime Database, le spread conserve les deux champs de `{ $value, id }`. Choisissez explicitement les champs à réécrire.

<FirebaseExample>

```js
this.user.id // -KguCoSMemQZw3JD6EPh
// l'id n'est pas énumérable
Object.keys(this.user).includes('id') // false

// il provient à l'origine de l'attribut `key`
dbRef(db, 'users/-KguCoSMemQZw3JD6EPh').key // '-KguCoSMemQZw3JD6EPh'
// Plus d'informations sur https://firebase.google.com/docs/reference/js/database.datasnapshot.md#datasnapshotkey
```

```js
this.user.id // jORwjIykFn1NmkdzTkhU
// l'id n'est pas énumérable
Object.keys(this.user).includes('id') // false

// il provient à l'origine de l'attribut `id`
doc(collection(db, 'users'), 'jORwjIykFn1NmkdzTkhU').id // 'jORwjIykFn1NmkdzTkhU'
// Plus d'informations sur https://firebase.google.com/docs/reference/js/firestore_.documentreference.md#documentreferenceid
```

</FirebaseExample>

Ce comportement peut être personnalisé avec l’[option `serialize`/`converter`](./global-options.md#Custom-serialize-converter). Notez que dans les deux cas, **vous devez conserver la propriété `id` pour que VueFire fonctionne correctement**.

### La `ref` du document (Firestore uniquement) %{#Document-s-ref-Firestore-only-}%

Pour modifier ou supprimer un document, son `id` suffit généralement :

```js
updateDoc(doc(db, 'todos', todo.id), { done: true })
```

Si le code ne connaît pas la collection, par exemple avec les résultats d’un groupe de collections, ajoutez la référence dans un converter :

```ts
import {
  collection,
  type DocumentReference,
  type FirestoreDataConverter,
  updateDoc,
} from 'firebase/firestore'
import { markRaw } from 'vue'
import { useCollection, useFirestore } from 'vuefire'

interface Todo {
  text: string
  done: boolean
  readonly id: string
  readonly ref?: DocumentReference
}

const converter: FirestoreDataConverter<Todo> = {
  toFirestore: (todo) => todo,
  fromFirestore(snapshot, options) {
    // non énumérable, comme l'`id` que VueFire ajoute par défaut
    return Object.defineProperties(snapshot.data(options), {
      id: { value: snapshot.id },
      ref: { value: markRaw(snapshot.ref) },
    }) as Todo
  },
}

const source = collection(useFirestore(), 'todos').withConverter(converter)
const todos = useCollection(source)

async function complete(todo: Todo) {
  if (!todo.ref) return false
  await updateDoc(todo.ref, { done: true })
  return true
}
```

- Gardez `markRaw()`. Sans lui, la lecture de `todo.ref` depuis une liaison lève une `TypeError`.
- Laissez la propriété non énumérable. VueFire traite une référence énumérable comme une [référence imbriquée](#References-Firestore-only-), et une écriture l’enregistrerait dans le document. Un spread tel que `{ ...todo }` omet `ref`.
- Si vos documents ont déjà un champ `ref`, choisissez un autre nom.
- `withConverter()` s’applique aux documents de cette source. Les références imbriquées sans converter propre utilisent le [converter global](./global-options.md#Custom-serialize-converter). Définissez donc `globalFirestoreOptions.converter` pour qu’ils aient aussi une `ref`.
- Avec le [SSR](./ssr.md), `ref` existe sur le serveur mais n’est pas sérialisée. Après l’hydratation, `todo.ref` reste `undefined` tant que le client n’a pas reçu les données, même si `pending` vaut `false`. Vérifiez `todo.ref` dans le gestionnaire d’événements et invitez l’utilisateur à réessayer si `complete()` renvoie `false`. Évitez d’utiliser `ref` dans le template affiché.

### GeoPoints (Firestore uniquement) %{#GeoPoints-Firestore-only-}%

VueFire conserve les instances [GeoPoint](https://firebase.google.com/docs/reference/js/firestore_.geopoint) de Firestore. Pour un document comportant un champ `location`, lisez `city.value.location.latitude` et `city.value.location.longitude` une fois le document chargé.

### Timestamps (Firestore uniquement) %{#Timestamps-Firestore-only-}%

Utilisez `event.value.date.toDate()` pour convertir un [Timestamp](https://firebase.google.com/docs/reference/js/firestore_.timestamp) Firestore en Date JavaScript. Vérifiez d’abord que le document et le champ existent. Par défaut, VueFire estime les timestamps serveur en attente (`snapshotOptions: { serverTimestamps: 'estimate' }`). Ils peuvent valoir `null` si vous modifiez `snapshotOptions` ou si vous utilisez un converter qui ignore les options du snapshot. Consultez [l’écriture des timestamps](./writing-data.md#Server-timestamps) pour les deux bases de données.

### Références (Firestore uniquement) %{#References-Firestore-only-}%

Dans Firestore, vous pouvez stocker des [références imbriquées](https://firebase.google.com/docs/firestore/manage-data/structure-data). Vous pouvez les voir comme des pointeurs vers des documents à l’intérieur d’un document. VueFire lie automatiquement les références trouvées dans les collections et les documents. Cela fonctionne aussi pour les références imbriquées (les références trouvées dans des références liées). Par défaut, VueFire s’arrête à ce niveau (2 niveaux d’imbrication), mais vous pouvez modifier ce comportement avec `maxRefDepth`.

Prenons des _utilisateurs_ qui possèdent des _documents_ consultés par d’autres _utilisateurs_. Voici par exemple **users/1** :

```js
{
  name: 'Claire',
  documents: [
    // Le document est stocké ailleurs. Ici, nous ne gardons qu'une référence
    doc(collection(db, 'documents'), 'gift-list'),
  ],
}
```

Dans l’exemple ci-dessus, `documents` est un tableau de références. Regardons le document identifié par `gift-list` :

```js
{
  content: '...',
  sharedWith: [
    doc(collection(db, 'users'), '2'),
    doc(collection(db, 'users'), '3'),
  ]
}
```

`sharedWith` est aussi un tableau de références, mais ces références pointent vers des utilisateurs. Les utilisateurs contiennent eux aussi des références vers des documents. Si nous liions automatiquement chaque référence imbriquée, nous pourrions donc obtenir une liaison qui consomme une quantité infinie de mémoire. Par défaut, si nous lions `users/1` avec VueFire, voici ce que nous obtenons :

```js
{
  name: 'Claire',
  documents: [
    {
      content: '...',
      sharedWith: [
        {
          name: 'Chris',
          documents: [
            'documents/chris-todo-list',
          ]
        },
        {
          name: 'Leon',
          documents: [
            'documents/leon-todo-list',
            'documents/leon-book',
          ],
        },
      ],
    },
  ],
}
```

`documents.sharedWith.documents` devient un tableau de chaînes. Ces chaînes sont en fait des _chemins_ que vous pouvez passer à `doc()`, comme dans `doc(db, 'documents/leon-book')`, pour obtenir la véritable référence du document. Comme il s’agit d’une chaîne et non d’une référence, il est possible d’afficher un document lié avec VueFire sous forme de texte brut.

Vous pouvez personnaliser ce comportement avec l’[option `maxRefDepth`](/api/vuefire/interfaces/UseDocumentOptions.html#maxRefDepth) :

```js
// remplace la valeur par défaut de maxRefDepth, qui est 2
useDocument(doc(db, 'users/1'), { maxRefDepth: 1 })
```

Pour en savoir plus sur [l’écriture de références dans la base de données](./writing-data.md#References), consultez la section [Écrire des données](./writing-data.md).

<!-- next -->
Sur `main` (fonctionnalité prévue pour VueFire 3.5, pas encore publiée), utilisez `waitForRefs: true` pour n’afficher un document qu’une fois ses références chargées.

Par défaut, un document apparaît dès qu’il arrive, avec des chemins à la place des références encore en cours de chargement. Avec `waitForRefs`, ces chemins n’apparaissent plus entre-temps :

```js
useDocument(doc(db, 'users/1'), { waitForRefs: true })
```

- Au premier chargement, la ref de `useDocument()` reste `undefined` jusqu’à l’arrivée du document et de ses références. `pending` reste à `true` jusque-là.
- Quand vous passez à un autre document, ou qu’une modification ajoute ou remplace une référence, la ref garde la version précédente jusqu’à ce que la nouvelle soit complète. `pending` reste à `false` pour une modification du même document. Utilisez `reset: true` pour vider immédiatement la ref au changement de document.
- Après le rendu côté serveur, les données hydratées restent à l’écran jusqu’à ce que les références soient de nouveau chargées dans le navigateur.

Si la première lecture ou conversion d’une référence échoue, le document peut quand même se charger avec le chemin de la référence. Une référence à un document inexistant devient `null`. Si une lecture ou une conversion ultérieure échoue, la référence conserve sa dernière valeur, sauf si l’accès est refusé ou si le document référencé attend ses propres références. Dans ces deux cas, VueFire remplace la valeur par le chemin. Si l’accès est refusé, un document parent en attente passe à `null` jusqu’à ce que sa nouvelle version soit prête. Si VueFire abandonne une mise à jour en cours pour une autre raison, il ne vide ce document que si la version précédente contient un objet au chemin concerné.

Comme d’habitude, en cas d’échec, `error` est renseignée et toute `promise` en attente est immédiatement rejetée. `pending` passe alors à `false`, même si d’autres références sont encore en cours de chargement.

Quand la nouvelle version supprime ou remplace une référence, VueFire cesse immédiatement d’écouter l’ancienne référence. Si l’accès est révoqué ensuite, ses données peuvent rester visibles jusqu’au chargement de la nouvelle version.

Les références situées au-delà de `maxRefDepth` restent des chemins. L’option s’applique à `useDocument()` et à `$firestoreBind()` sur un document. Elle ne change rien aux collections, qui disposent de `wait` pour leur premier chargement. Pour l’activer sur tous les documents, définissez `globalFirestoreOptions.waitForRefs = true`.
<!-- end -->

### Valeurs primitives (Database uniquement) %{#Primitive-values-Database-only-}%

Dans Realtime Database, vous pouvez ajouter avec _push_ des valeurs primitives comme des chaînes, des nombres, des booléens, etc. Lorsque vous appelez `useDatabaseList()` sur une ref de base de données qui contient des valeurs primitives, **vous obtenez une valeur légèrement différente**. Au lieu d’un tableau de valeurs, vous obtenez un tableau d’objets **avec une propriété `$value` et une propriété `id`**. En effet, VueFire doit garder la trace de la clé de chaque valeur pour pouvoir l’ajouter, la mettre à jour ou la supprimer.

```js
import { ref as databaseRef, push } from 'firebase/database'

const numbersRef = databaseRef(db, 'numbers')
// ajouter quelques nombres
push(numbersRef, 24)
push(numbersRef, 7)
push(numbersRef, 10)

const numberList = useDatabaseList(numbersRef)
// [{ $value: 24, id: '...' }, { $value: 7, id: '...' }, { $value: 10, id: '...' }]
// notez que l'ordre peut être différent
```

## TypeScript %{#TypeScript}%

Pour imposer un type, il suffit de passer un type générique lorsque vous utilisez les différents composables :

<FirebaseExample>

```ts
const contacts = useDatabaseList<Contact>(dbRef(db, 'contacts'))
const settings = useDatabaseObject<Settings>(dbRef(db, 'settings/someId'))
```

```ts
const contacts = useCollection<Contact>(collection(db, 'contacts'))
const settings = useDocument<Settings>(
  doc(collection(db, 'settings'), 'someId')
)
```

</FirebaseExample>

Les annotations de type n’aident qu’à la compilation. Utilisez `withConverter()` pour vérifier les champs à la lecture des documents Firestore.

### `.withConverter()` de Firestore %{#Firestore-withConverter-}%

<!-- stable -->

Avec VueFire 3.4 (version stable), une exception dans le converter d’une collection en direct peut interrompre le snapshot initial et laisser la liaison en attente.

<!-- end -->

<!-- next -->

Évitez de lever une exception dans le converter d’une collection en direct. Sur `main` (fonctionnalité prévue pour VueFire 3.5, pas encore publiée), une exception renseigne `error` et arrête la liaison : un seul document non valide interrompt donc les mises à jour de toute la collection.

<!-- end -->

Cet exemple affiche `Untitled todo` lorsque le texte est absent ou invalide et ne considère comme terminée qu’une tâche dont `done` vaut le booléen `true`. Ces valeurs par défaut s’appliquent aux données affichées. Elles ne modifient pas le document stocké.

```ts
import { collection, type FirestoreDataConverter } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

interface Todo {
  readonly id: string
  text: string
  done: boolean
}

const converter: FirestoreDataConverter<Todo> = {
  toFirestore: ({ id, ...fields }) => fields,
  fromFirestore(snapshot, options) {
    const data = snapshot.data(options)
    const todo = {
      id: snapshot.id,
      text: typeof data.text === 'string' ? data.text : 'Untitled todo',
      done: data.done === true,
    }
    // Garder l'ID du document non énumérable, comme VueFire le fait par défaut.
    return Object.defineProperty(todo, 'id', { enumerable: false, writable: false })
  },
}

const source = collection(useFirestore(), 'todos').withConverter(converter)
const todos = useCollection(source)
```

Renvoyez des données simples et sérialisables pour le [SSR](./ssr.md). Depuis VueFire 3.3, les instances de classe imbriquées conservent leurs méthodes, mais VueFire ne suit pas les références de documents qu’elles contiennent. Realtime Database utilise plutôt un [serializer](./global-options.md).
