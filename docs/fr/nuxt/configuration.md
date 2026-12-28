---
description: Configurez le module Nuxt VueFire dans nuxt.config.ts et choisissez les fonctionnalités Firebase à activer pour votre application.
---

# Configuration du module %{#Module-configuration}%

Enregistrez `nuxt-vuefire` une seule fois dans `nuxt.config.ts`. Placez les paramètres de l’application web Firebase sous `vuefire.config`, et les fonctionnalités voulues à côté. Si vous démarrez un projet, [installez d’abord les paquets](./getting-started.md#Installation).

```ts
export default defineNuxtConfig({
  modules: ['nuxt-vuefire'],
  vuefire: {
    config: {
      apiKey: '...',
      authDomain: '...',
      projectId: '...',
      appId: '...',
      databaseURL: '...',
      storageBucket: '...',
    },
    auth: true,
  },
})
```

Copiez les valeurs depuis votre application web Firebase. Omettez `databaseURL` et `storageBucket` si vous n’utilisez pas ces services. Le module rend `config` accessible au navigateur. Gardez les identifiants de compte de service sur le serveur.

## Choisir les fonctionnalités nécessaires %{#Choose-the-features-you-need}%

| Option | Quand l’utiliser |
| --- | --- |
| `config` | Obligatoire. Le module passe cet objet à `initializeApp()`. |
| `auth` | Activez l’[authentification](./auth.md) avec `true` (`false` par défaut). Le SSR authentifié nécessite des identifiants Admin ou des émulateurs. |
| `auth.sessionCookie` | Active le [SSR pour les utilisateurs connectés](./auth.md#Session-Cookie) avec un objet d’options Auth. Désactivée par défaut. |
| `appCheck` | Définissez un [fournisseur et une clé de site](./app-check.md) pour initialiser App Check. |
| `emulators` | [Détecte les émulateurs en cours d’exécution](./emulators.md) en développement. Définissez-la à `false` pour la désactiver. |
| `useRole` | Active les plugins serveur avec un [compte de service d’exécution](./environment-variables.md#Admin-SDK). Vaut `false` par défaut. |
| `admin.options` | Passe à l’Admin SDK des options d’initialisation réservées au serveur, comme `projectId`. Configurez les identifiants séparément. |

Consultez les [types des options du module](/api/nuxt-vuefire/interfaces/VueFireNuxtModuleOptions.md) pour les signatures complètes. Redémarrez Nuxt après avoir modifié les options du module.

### Choisir une base de données Firestore %{#Choose-a-Firestore-database}%

Avec Nuxt VueFire 1.3, `useFirestore()` renvoie la base de données `(default)`. Pour utiliser une base de données nommée, installez `firebase@9.23.0` ou une version ultérieure, importez `getFirestore` depuis `firebase/firestore` et appelez `getFirestore(useFirebaseApp(), 'archive')`. Si vous utilisez l’émulateur, connectez cette instance avant toute lecture ou écriture.

<!-- next -->
Sur `main` (fonctionnalité prévue pour Nuxt VueFire 1.4 et VueFire 3.5, pas encore publiée), définissez `vuefire.firestore.databaseId` dans `nuxt.config.ts` pour utiliser `archive` sur le serveur et dans le navigateur.

```ts
export default defineNuxtConfig({
  modules: ['nuxt-vuefire'],
  vuefire: {
    config: { apiKey: '...', projectId: '...', appId: '...' },
    firestore: { databaseId: 'archive' },
  },
})
```

Dans le setup d’un composant, `useFirestore()` renvoie désormais `archive`, que Nuxt l’importe automatiquement ou que vous l’importiez depuis `vuefire`. Passez `databaseId` pour choisir une autre base de données le temps d’un appel.

```ts
const archive = useFirestore()
const reports = useFirestore({ databaseId: 'reports' })
const primary = useFirestore({ databaseId: '(default)' })
```

Ce réglage s’applique uniquement à l’application Firebase initialisée par Nuxt VueFire. `useFirestore('shop')` sélectionne toujours l’application `shop`. Les appels directs au SDK Firebase conservent leurs valeurs par défaut.

Dans le hook `app:rendered` côté serveur, `state.f` contient les clés de `archive` et de `(default)`. Si une clé existe dans les deux bases, la lecture renvoie la valeur de `archive`. `delete state.f.profile` supprime la clé des deux caches.

Si les deux caches contiennent `profile`, `delete state.f.profile.secret` modifie uniquement l’objet de `archive`. Supprimez les champs imbriqués dans chaque cache concerné de `state.databases`. La vue serveur `state.f` ne prend en charge ni `Object.defineProperty` ni `Object.freeze`.

Sur l’état enregistré, `delete state.f` supprime de `payload.vuefire` tous les caches Firestore de VueFire, y compris celui de `reports`. Filtrez séparément les copies que votre application conserve ailleurs, par exemple dans `useState`. Supprimer `f` sur une simple copie ne suffit pas. Si vous remplacez cet état, enregistrez-le d’abord avec `nuxtApp.payload.vuefire = useSSRInitialState(replacement, firebaseApp, nuxtApp.vueApp)`, puis supprimez `nuxtApp.payload.vuefire.f`.

Pour filtrer une seule base, modifiez son cache dans `state.databases`. Ce plugin serveur supprime une clé de tous les caches.

```js
export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.hook('app:rendered', () => {
    const state = nuxtApp.payload.vuefire
    const caches = state.databases ? Object.values(state.databases) : [state.f]
    for (const cache of caches) delete cache.profile
  })
})
```

Si vous configurez `databaseId` et activez l’[émulateur Firestore](./emulators.md), Nuxt connecte `(default)` au démarrage. Chaque base nommée, y compris `archive`, est connectée la première fois que vous la sélectionnez avec `useFirestore()`. Si vous utilisez d’abord `getFirestore(app, 'archive')`, appelez `connectFirestoreEmulator()` sur cette instance avant toute lecture ou écriture. Connectez les autres applications Firebase manuellement.
<!-- end -->

### Firestore dans le payload Nuxt %{#Firestore-payloads}%

**À partir de `nuxt-vuefire` 1.3**, si votre application utilise uniquement Auth, ajoutez `firestorePayload: false` sous `vuefire` pour éviter que les gestionnaires de payload Firestore chargent Firestore dans le bundle client.

Conservez la valeur par défaut (`true`) si le payload Nuxt peut contenir des valeurs Firestore comme `Timestamp`, `GeoPoint` ou `Bytes`, même si seul le serveur les crée. Les identifiants de documents non énumérables sont préservés dans les deux cas. D’autres imports peuvent toujours inclure Firestore dans le bundle.

## Imports automatiques %{#Auto-imports}%

Dans une application Nuxt où les imports automatiques sont activés, utilisez ces fonctions directement dans le setup des composants. Importez les fonctions du SDK Firebase comme `collection`, `doc` et `signOut` depuis leurs paquets Firebase.

| Service | Fonctions disponibles |
| --- | --- |
| Application Firebase | `useFirebaseApp()` |
| Firestore | `useFirestore()`, `useCollection()`, `useDocument()`, `useCollectionMap()` (pas encore publié, prévu pour Nuxt VueFire 1.4 et VueFire 3.5) |
| Realtime Database | `useDatabase()`, `useDatabaseList()`, `useDatabaseObject()` |
| Cloud Storage | `useFirebaseStorage()`, `useStorageFile()`, `useStorageFileUrl()`, `useStorageFileMetadata()` |
| Authentification, si elle est activée | `useFirebaseAuth()`, `useCurrentUser()`, `getCurrentUser()` |

<!-- next -->

Sur `main` (fonctionnalité prévue pour VueFire 3.5, pas encore publiée), `useStorageList()` est également disponible.

<!-- end -->

Pour des imports explicites, utilisez `#imports` pour les wrappers Nuxt. Les helpers utilisateur s’appuient sur l’application Nuxt courante pour retrouver la bonne requête pendant le SSR.

```vue
<script setup>
import { useFirebaseApp } from '#imports'

const projectId = useFirebaseApp().options.projectId
</script>

<template>
  <p>Connected to {{ projectId }}</p>
</template>
```

## Ajouter un autre service Firebase %{#Add-another-Firebase-service}%

Utilisez l’application initialisée que renvoie `useFirebaseApp()`. Pour les SDK réservés au navigateur, créez un [plugin client pour Analytics](/fr/guide/other-firebase-services.md#Nuxt). Vous n’avez pas besoin d’un second appel à `initializeApp()` ni à `app.use(VueFire)`.
