---
description: Installez nuxt-vuefire, configurez Firebase et affichez dans une page Nuxt une liste de tâches en direct avec Firestore ou Realtime Database.
---

# Premiers pas avec Nuxt %{#Getting-Started-with-Nuxt}%

Le module Nuxt initialise Firebase, enregistre VueFire et importe automatiquement les composables de VueFire. Si vous utilisez Vue sans Nuxt, suivez le [guide d’installation pour Vue](/fr/guide/getting-started.md).

Vous découvrez Firebase ? [Essayez les émulateurs](./emulators.md) avec un projet de démonstration. Vous mettez à jour une application existante ? Suivez la [liste de contrôle pour passer à la 1.2](./upgrading.md).

## Installation %{#Installation}%

Utilisez **Nuxt 3.6.2 ou une version ultérieure** (y compris Nuxt 4).

<!-- stable -->
La version publiée `nuxt-vuefire@1.2.0` déclare Nuxt 3.1.0 comme minimum. Vérifiez donc directement votre version de Nuxt.
<!-- end -->

Installez **Node.js 22 ou une version ultérieure** et vérifiez aussi les prérequis de votre version de Nuxt.

Si la version de Nuxt est inférieure au minimum déclaré par le module installé, Nuxt désactive VueFire et affiche « Module `vuefire` is disabled ». Un import explicite comme `import { useCurrentUser } from '#imports'` peut alors faire échouer la compilation.

<!-- stable -->
Installez le module avec VueFire et le SDK JS de Firebase dans votre projet Nuxt.

::: code-group Gestionnaires de paquets

```sh [pnpm]
pnpm add firebase vuefire nuxt-vuefire
```

```sh [yarn]
yarn add firebase vuefire nuxt-vuefire
```

```sh [npm]
npm install firebase vuefire nuxt-vuefire
```

:::
<!-- end -->

<!-- next -->
Pour **Nuxt VueFire 1.3 (version à venir)**, [générez d’abord l’archive VueFire](../guide/getting-started.md#Installation). Compilez ensuite le module Nuxt dans le même dépôt.

```sh
pnpm -C packages/nuxt run build
pnpm -C packages/nuxt pack
```

Dans votre projet Nuxt, remplacez les deux chemins de l’exemple par ceux des archives générées.

```sh
npm install firebase ./vuefire.tgz ./nuxt-vuefire.tgz
```
<!-- end -->

Pour le [rendu côté serveur](./ssr.md) (activé par défaut), installez aussi l’Admin SDK et ses dépendances pairs. Ignorez cette étape si vous définissez `ssr: false`.

::: code-group Gestionnaires de paquets

```sh [pnpm]
pnpm install firebase-admin firebase-functions @firebase/app-types
```

```sh [yarn]
yarn add firebase-admin firebase-functions @firebase/app-types
```

```sh [npm]
npm install firebase-admin firebase-functions @firebase/app-types
```

:::

Nuxt VueFire nécessite VueFire 3.3 ou plus récent. Il prend en charge `firebase` `^9.0.0 || ^10.0.0 || ^11.1.0 || ^12.0.0 || ^13.0.0` et `firebase-admin` `^11.3.0 || ^12.2.0 || ^13.0.1 || ^14.0.0`.

## Configuration %{#Configuration}%

[Enregistrez une application web dans Firebase](https://firebase.google.com/docs/web/setup#register-app). Ajoutez `nuxt-vuefire` à `modules` dans `nuxt.config.ts` et remplacez les valeurs d’exemple de `vuefire.config` par la configuration de votre application web. Ne mettez pas les identifiants de l’Admin SDK dans cette configuration publique.

```ts
export default defineNuxtConfig({
  modules: ['nuxt-vuefire'],
  vuefire: {
    config: {
      apiKey: '...',
      authDomain: '...',
      projectId: '...',
      appId: '...',
    },
  },
})
```

### Écouter une collection Firestore %{#Listen-to-a-Firestore-collection}%

[Créez une base de données Firestore](https://firebase.google.com/docs/firestore/quickstart) et ajoutez un document à la collection `todos`. Donnez à son champ `text` la chaîne `Buy milk`. Vérifiez que votre application a le droit de lire la collection.

Dans une nouvelle application Nuxt, remplacez l’écran d’accueil de `app/app.vue` (`app.vue` avec Nuxt 3) par ce composant.

<!--@include: ../../../README.md#firestore-todos-->

Lancez `npm run dev` et ouvrez l’application. Remplacez **Buy milk** par **Buy oat milk** dans la console Firebase. La liste devrait se mettre à jour sans recharger la page.

### Utiliser Realtime Database à la place %{#Use-Realtime-Database-instead}%

Ajoutez `databaseURL` à `vuefire.config` et suivez l’[exemple Realtime Database](./realtime-data.md#Read-a-Realtime-Database-list). Vous pouvez utiliser les deux bases de données dans la même application.

## Fonctionnalités serveur %{#Server-features}%

### Configurer l’Admin SDK %{#Configuring-the-Admin-SDK}%

Pour identifier les utilisateurs lors du rendu côté serveur, configurez les identifiants du SDK Admin ou lancez les [émulateurs](./emulators.md).

<!-- stable -->
Avec `nuxt-vuefire@1.2.0`, les identifiants ou les émulateurs sont nécessaires dès que le SSR et `auth` sont tous deux activés.
<!-- end -->

<!-- next -->
Avec `nuxt-vuefire` 1.3 (version à venir), sans ces éléments, le serveur effectue un rendu anonyme et la connexion fonctionne dans le navigateur.
<!-- end -->

Sur Firebase App Hosting, définissez `vuefire.useRole` à `true` pour activer les plugins serveur avec le compte de service d’exécution. Ne définissez pas `GOOGLE_APPLICATION_CREDENTIALS` pour utiliser les identifiants par défaut de l’application. Cette option n’accorde aucune autorisation au compte.

```ts
export default defineNuxtConfig({
  vuefire: {
    useRole: true,
    auth: { enabled: true, sessionCookie: true },
    // Gardez votre configuration Firebase ici.
  },
})
```

En développement local, [lancez les émulateurs](./emulators.md) ou [fournissez des identifiants serveur](./environment-variables.md#Admin-SDK). Gardez les identifiants en dehors de la configuration publique de l’application web.

### Configuration supplémentaire %{#Additional-configuration}%

Activez [Auth](./auth.md) pour suivre la connexion et [App Check](./app-check.md) pour attester les requêtes. La [référence de configuration](./configuration.md) explique quels paramètres s’appliquent dans le navigateur et lesquels nécessitent un serveur.

## Imports automatiques %{#Auto-imports}%

Nuxt importe automatiquement `useFirestore()` et `useCollection()` : vous pouvez donc omettre l’import depuis `vuefire` dans l’exemple ci-dessus. Gardez l’import de `collection` depuis `firebase/firestore`.

Consultez [tous les imports automatiques](./configuration.md#Auto-imports), y compris les helpers utilisateur de Nuxt qui tiennent compte de la requête.

## Étapes suivantes %{#Next-steps}%

- [Filtrez et ajoutez des tâches](./realtime-data.md) ou [téléversez un fichier](./storage.md).
- [Protégez une page de compte](./auth.md#Protect-a-route) et [effectuez son rendu côté serveur](./ssr.md).
- [Préparez un déploiement](./deployment.md) et [vérifiez les variables d’environnement](./environment-variables.md).

Pour un exemple complet, essayez le [starter pour le forfait Spark](https://github.com/posva/nuxt--vuefire-example-spark-plan) ou le [starter pour le forfait Blaze](https://github.com/posva/nuxt--vuefire-example-blaze-plan).
