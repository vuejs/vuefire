---
description: Passez de VueFire 3.3 à 3.4 et vérifiez l’état des requêtes, les applications Firebase nommées et les erreurs d’autorisation dans vos liaisons.
---

# Passer à VueFire 3.4 %{#Upgrade-to-VueFire-3-3}%

Installez VueFire 3.4 dans votre application Vue. Si votre version du SDK Firebase est compatible, vous pouvez la conserver.

```sh
npm install vuefire@3.4.0
```

Avec Nuxt, [mettez à jour les deux paquets ensemble](/fr/nuxt/upgrading.md). Vous venez de VueFire 2 ? Commencez par le [guide de migration](/fr/cookbook/migration-v2-v3.md).

- Si vous utilisez l’[Options API](./getting-started.md#Options-API) avec Vue 2.7 ou 3.2, passez à VueFire 3.4 pour les liaisons de données.
- Après un refus d’accès, VueFire attend côté client la confirmation du serveur lorsque vous [liez à nouveau le même document ou la même requête](./realtime-data.md#Subscription-state) dans la même instance Firestore. Testez les états de chargement et d’erreur hors ligne.
- Avec VueFire 3.4, les listes Realtime Database liées via l’Options API reviennent à `[]` au lieu de `null` en cas de refus d’accès.
- Si vous utilisez Vite et sérialisez des données Firestore avec `devalue`, vous pouvez ajouter [`VueFireVite()`](./ssr.md#Smaller-Firestore-client-bundles) pour exclure les exports Firestore inutilisés du bundle client de production.
- Pour supprimer un fichier envoyé, appelez [`deleteObject()`](./storage.md#Deleting-a-file) sur sa liaison.

Si vous partez de VueFire 3.2, vérifiez également les changements suivants.

## Vérifier le rendu côté serveur %{#Check-server-rendering}%

Le setup des composants et `app.runWithContext()` fournissent déjà une application Vue. En dehors de ce contexte, passez explicitement l’application Vue de la requête courante. C’est important lorsque plusieurs applications Vue partagent une application Firebase.

```ts
import { usePendingPromises, useSSRInitialState } from 'vuefire'

// Avant le rendu de la requête
const state = useSSRInitialState(undefined, firebaseApp, app)

// Après l'enregistrement des liaisons en dehors des composants
await usePendingPromises(firebaseApp, app)
```

Pour les helpers Auth côté serveur en dehors d’un contexte Vue, utilisez `useCurrentUser(undefined, app)` ou `await getCurrentUser(undefined, app)`. Consultez [l’isolation des requêtes](./ssr.md#Request-isolation-in-VueFire-3-3).

Avec Vue 2.7, en SSR ou avec des applications Firebase nommées, appelez `VueFire(app, { firebaseApp })` sur chaque application racine. Consultez la [configuration pour Vue 2](./getting-started.md#Vue-2).

## Vérifier les changements dans vos composants %{#Check-changes-in-your-components}%

- **Accès en lecture** — En cas de refus, les collections Firestore et `useDatabaseList()` sont réinitialisés à `[]`. Les documents, les objets, les URL et les métadonnées Storage deviennent `null`. [Gérez les échecs de lecture](/fr/cookbook/loading-state.md) avant d’afficher un état vide.
- **Applications Firebase nommées** — Passer un nom à `useFirebaseApp`, `useFirestore`, `useDatabase` ou `useFirebaseStorage` sélectionne exactement cette application, y compris dans les composants. Un nom inexistant lève une erreur. Omettez l’argument pour utiliser l’application installée.
- **Converters Firestore** — VueFire conserve les instances de classe imbriquées et ne parcourt pas les références qu’elles contiennent. Renvoyez des objets simples pour les champs contenant des références que VueFire doit suivre.
- **App Check** — Les builds de production ignorent l’option de débogage. Vérifiez le fournisseur déployé avant d’imposer App Check.

## Vérifier les identifiants du serveur %{#Check-server-credentials}%

Ces changements concernent `vuefire/server`, qui s’exécute sur votre serveur.

- **Révocation de session** — `decodeSessionCookie()` vérifie la révocation par défaut. Cela nécessite l’autorisation de lire les utilisateurs Firebase Auth et ajoute une requête pour chaque session valide. Passez `false` comme troisième argument pour ignorer cette vérification ; les sessions révoquées restent alors valides jusqu’à leur expiration.
- **Ordre des identifiants** — `ensureAdminApp()` vérifie d’abord `GOOGLE_APPLICATION_CREDENTIALS`, même pour un chemin de fichier. `FIREBASE_PRIVATE_KEY` ne prime sur le compte de la plateforme Firebase que si cette variable est absente. Supprimez les deux variables pour utiliser les identifiants de la plateforme.
- **Messages d’erreur** — Les erreurs levées lors de l’initialisation de l’Admin SDK ou de la création d’un jeton App Check n’incluent plus le message ni le code d’origine du SDK. Consultez les journaux et la configuration de votre serveur au lieu de vous fier à ces messages.

Consultez les [notes de version de la 3.4.0](https://github.com/vuejs/vuefire/blob/v3.4.0/CHANGELOG.md) pour la liste complète des changements.
