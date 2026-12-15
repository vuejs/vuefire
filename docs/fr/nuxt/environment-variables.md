---
description: Séparez les paramètres web publics de Firebase des identifiants serveur et configurez les variables d’environnement de Nuxt VueFire.
---

# Variables d’environnement %{#Environment-variables}%

Nuxt VueFire utilise des paramètres publics pour initialiser l’application web Firebase, et des paramètres serveur distincts pour l’Admin SDK. Définissez les variables de déploiement sur l’hébergeur. Nuxt ne lit pas de fichier `.env` local lorsque vous démarrez un serveur déjà construit.

## Paramètres publics de l’application web %{#Public-web-app-settings}%

Déclarez les champs que Nuxt doit remplacer. Les chaînes vides ci-dessous sont des espaces réservés. Fournissez les valeurs correspondantes avant de démarrer l’application.

```ts
export default defineNuxtConfig({
  modules: ['nuxt-vuefire'],
  vuefire: {
    config: {
      apiKey: '',
      authDomain: '',
      projectId: '',
      appId: '',
    },
  },
})
```

```dotenv
NUXT_PUBLIC_VUEFIRE_CONFIG_API_KEY=your-web-api-key
NUXT_PUBLIC_VUEFIRE_CONFIG_AUTH_DOMAIN=your-project.firebaseapp.com
NUXT_PUBLIC_VUEFIRE_CONFIG_PROJECT_ID=your-project
NUXT_PUBLIC_VUEFIRE_CONFIG_APP_ID=your-web-app-id
```

Nuxt expose ces valeurs via `useRuntimeConfig().public.vuefire.config`. Pour un site statique généré, fournissez-les au moment du build et régénérez le site après chaque modification. Consultez [la configuration d’exécution de Nuxt](https://nuxt.com/docs/4.x/guide/going-further/runtime-config).

## Admin SDK %{#Admin-SDK}%

Pour les [sessions SSR](./auth.md#Session-Cookie) ou [App Check côté serveur](./app-check.md#Server-rendering), le module décide pendant sa configuration quels plugins inclure. Fournissez un chemin d’identifiants au moment du build et rendez les identifiants disponibles sur le serveur en cours d’exécution, ou configurez le rôle d’exécution sur App Hosting. Ajouter simplement une variable après un build ne permet pas d’ajouter un plugin manquant.

- **Développement local** — Privilégiez les [émulateurs](./emulators.md). Si vous avez besoin d’un compte de service, faites pointer `GOOGLE_APPLICATION_CREDENTIALS` vers un fichier privé situé en dehors de votre dépôt. Le module résout les chemins relatifs à partir de la racine du projet Nuxt.
- **Firebase App Hosting** — Définissez `vuefire.useRole: true` et ne définissez pas `GOOGLE_APPLICATION_CREDENTIALS` pour utiliser les Application Default Credentials. Le compte d’exécution doit tout de même avoir les autorisations nécessaires aux opérations que vous activez.
- **Autres hébergeurs** — Utilisez un fichier d’identifiants monté, ou fournissez le JSON du compte de service sur une seule ligne dans `GOOGLE_APPLICATION_CREDENTIALS` via le gestionnaire de secrets de votre hébergeur. Le JSON en ligne est prioritaire sur les identifiants de la plateforme.

```dotenv
GOOGLE_APPLICATION_CREDENTIALS=/path/to/private/service-account.json
```

Ne placez jamais de données de compte de service dans `NUXT_PUBLIC_*`, dans `vuefire.config` ou dans le code client. Gardez les fichiers `.env` locaux et les fichiers d’identifiants hors du contrôle de version.

## AppCheck %{#AppCheck}%

En développement, `FIREBASE_APPCHECK_DEBUG_TOKEN` fournit un [jeton de débogage enregistré](./app-check.md#Debug-Tokens) si `appCheck.debug` n’est pas défini ou vaut `true`. Ne l’utilisez que dans un environnement privé. Un `debug: false` explicite désactive ce remplacement. Les builds de production désactivent le débogage.

## Outils de débogage %{#Debugging-utilities}%

La [détection des émulateurs](./emulators.md) est active par défaut en développement. Pour un test en mode production, définissez `VUEFIRE_EMULATORS=true` avant le build. Aucune autre valeur n’active la détection, et `vuefire.emulators: false` l’emporte toujours.

Pour les services signalés par le Hub, les variables suivantes peuvent remplacer les adresses détectées. Utilisez le format `host:port`, sans schéma d’URL.

| Service | Variable |
| --- | --- |
| Firestore | `FIRESTORE_EMULATOR_HOST` |
| Realtime Database | `FIREBASE_DATABASE_EMULATOR_HOST` |
| Authentification | `FIREBASE_AUTH_EMULATOR_HOST` |
| Storage | `FIREBASE_STORAGE_EMULATOR_HOST` |
| Functions | `FIREBASE_FUNCTIONS_EMULATOR_HOST` |

Supprimez les remplacements de test avant de construire et de déployer une application en production.
