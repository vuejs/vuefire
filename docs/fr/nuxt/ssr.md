---
description: Chargez les données Firebase pendant le rendu côté serveur de Nuxt, attribuez des clés aux requêtes et hydratez les liaisons des utilisateurs connectés.
---

# Rendu côté serveur dans Nuxt %{#Server-side-rendering-in-Nuxt}%

Utilisez le rendu côté serveur (SSR) lorsque la première réponse HTML doit contenir des données Firebase. Nuxt VueFire enregistre le plugin VueFire pour chaque application Vue et transfère les données initiales au navigateur. Vous pouvez utiliser le même composant pour le rendu côté serveur et pour les mises à jour en direct.

## Qu’est-ce qui s’exécute où ? %{#What-runs-where}%

1. Pendant le setup, `useDocument()` ou `useCollection()` enregistre une lecture initiale. Vue attend les hooks de prefetch des composants avant le rendu.
2. Nuxt VueFire stocke l’état initial dans le payload de la requête courante. L’état et les lectures en cours appartiennent à cette application Vue, même si les requêtes partagent une application Firebase.
3. Le navigateur hydrate le composant à partir du payload et écoute les mises à jour. Lorsque vous quittez la page, VueFire arrête les écouteurs du composant.

Avec Nuxt VueFire 1.3 et VueFire 3.4 sur un serveur prenant en charge `AsyncLocalStorage` nativement, `useFirestore()` conserve l’application Firebase de la requête après `await` dans les middlewares et plugins Nuxt. La fonction `useFirebaseApp()` importée automatiquement exige le contexte Nuxt, qui peut être perdu après `await`. Pour les appels directs au SDK Firebase, récupérez l’application avec `const app = useFirebaseApp()` avant le premier `await`, puis passez-la à `getFirestore(app)`. L’application par défaut peut correspondre à une session invitée.

Laissez activés les payloads JSON enrichis de Nuxt. VueFire s’en sert pour restaurer les types Firestore dans le navigateur. Si un `Timestamp` perd sa méthode `toDate()` ou `toMillis()` après le rechargement d’une page, vérifiez votre [version de Nuxt](./getting-started.md#Installation) et supprimez tout paramètre `experimental.renderJsonPayloads: false`.

Vous n’avez pas besoin d’appeler `useSSRInitialState()` ou `usePendingPromises()` pour ces liaisons de composants. Gardez les refs propres à l’utilisateur dans le setup ou dans un composable appelé depuis le setup. Une ref au niveau du module peut survivre à la requête.

## Choisir une clé SSR %{#Choose-an-SSR-key}%

VueFire peut déduire une clé du chemin d’un document. Des requêtes avec des filtres différents peuvent partager ce chemin. Donnez à chaque liaison un `ssrKey` stable et unique lorsque vous utilisez des requêtes ou que vous liez deux fois la même source. Utilisez les mêmes clés sur le serveur et dans le navigateur.

```vue
<script setup>
import { collection, query, where } from 'firebase/firestore'

const todos = collection(useFirestore(), 'todos')
const open = useCollection(query(todos, where('done', '==', false)), {
  ssrKey: 'todos-open',
})
const completed = useCollection(query(todos, where('done', '==', true)), {
  ssrKey: 'todos-completed',
})
</script>

<template>
  <p>{{ open.length }} open, {{ completed.length }} completed</p>
</template>
```

Essayez cet exemple avec les [données des tâches](./realtime-data.md#Filter-a-Firestore-collection). Affichez le code source de la page pour vérifier les compteurs initiaux. Modifiez ensuite le champ `done` d’un document et regardez les compteurs se mettre à jour dans le navigateur.

## Données réservées au navigateur %{#Browser-only-data}%

Si le serveur ne peut pas lire les données d’un utilisateur, déplacez la liaison dans un composant enfant et affichez cet enfant dans [`<ClientOnly>`](https://nuxt.com/docs/4.x/api/components/client-only). Si vous ne placez que le template dans `<ClientOnly>`, le setup du composant parent s’exécute quand même sur le serveur.

```vue
<template>
  <ClientOnly>
    <PrivateTodos />
    <template #fallback>Loading your todos…</template>
  </ClientOnly>
</template>
```

Pour une application uniquement côté client, définissez `ssr: false` au premier niveau de `nuxt.config.ts`. Consultez les [options de déploiement](./deployment.md) pour les routes statiques et hybrides.

## Pages pour utilisateurs connectés %{#Signed-in-pages}%

La persistance du navigateur ne suffit pas à identifier le visiteur lors de la requête HTTP initiale. Pour effectuer le rendu d’une page privée côté serveur, configurez les [cookies de session](./auth.md#Session-Cookie) et l’Admin SDK. Une session vérifiée permet au serveur de se connecter en tant qu’utilisateur. Les Firebase Security Rules de l’utilisateur s’appliquent toujours au SDK web.

Nuxt VueFire envoie `Cache-Control: private, no-store` sur les pages rendues pour un utilisateur connecté. Évitez le prérendu ou le partage de réponses en cache pour les routes personnalisées. Tout ce que vous affichez ou sérialisez dans le payload est accessible au navigateur.

Si des données manquent après un rechargement, comparez la [réponse de session](./auth.md#Check-the-session-endpoint), les autorisations de lecture et les clés SSR. Consultez le [guide SSR principal](/fr/guide/ssr.md) pour les liaisons en dehors du setup des composants.
