---
description: Connectez Nuxt VueFire à la Firebase Local Emulator Suite et testez en local l’authentification, les données et les Security Rules.
---

# Émulateurs locaux %{#Local-emulators}%

Utilisez la Firebase Local Emulator Suite pour essayer la connexion, modifier des données de test et mettre à l’épreuve les Security Rules. Nuxt VueFire détecte les services en cours d’exécution pendant la configuration du module. Il ne démarre pas les émulateurs.

## Démarrer Firebase en premier %{#Start-Firebase-first}%

1. [Installez la CLI Firebase et les prérequis des émulateurs](https://firebase.google.com/docs/emulator-suite/install_and_configure). Lancez `firebase init emulators` dans votre projet et sélectionnez les services voulus. Configurez des règles locales pour les données que vous comptez lire et écrire.
2. Utilisez un ID de projet de démonstration comme `demo-vuefire` à la fois pour la CLI et pour `vuefire.config.projectId`. Vos essais restent ainsi séparés des données du projet réel. Définissez `databaseURL` et `storageBucket` lorsque vous testez ces services.
3. Dans un terminal, démarrez les émulateurs sélectionnés. Retirez de la commande les services inutilisés.

```sh
firebase emulators:start --project demo-vuefire --only auth,firestore,database,storage
```

Une fois que la CLI indique que les émulateurs sont prêts, démarrez Nuxt dans un second terminal.

```sh
npm run dev
```

Cherchez `Enabling firestore emulator` et les messages similaires dans les journaux de Nuxt. Vérifiez le projet et les ports avant d’écrire des données. Dans l’Emulator UI, ajoutez sous `todos` un document dont `text` vaut `Buy milk` et `done` vaut `false`. La [liste filtrée](./realtime-data.md#Filter-a-Firestore-collection) devrait se mettre à jour.

## Fonctionnement de la détection %{#How-discovery-works}%

Pendant le développement, le module interroge l’Emulator Hub à l’adresse `http://127.0.0.1:4400/emulators` pour Auth, Firestore, Realtime Database, Functions et Storage. Il se connecte aux services que le Hub signale. Vous devez tout de même [activer Auth](./auth.md) pour utiliser les composables Auth.

Avec les [cookies de session](./auth.md#Session-Cookie) et sans identifiants Admin, définissez aussi `vuefire.admin.options.projectId` avec l’ID du projet de l’émulateur, par exemple `demo-vuefire`. Sinon, le serveur risque de ne pas pouvoir vérifier le cookie de session et affiche les utilisateurs connectés comme déconnectés.

Si le Hub est injoignable, l’application peut se rabattre sur les services Firebase configurés. Redémarrez Nuxt si vous démarrez ou modifiez des émulateurs après le chargement de Nuxt. Vérifiez la réponse du Hub s’il manque un service. Un fichier `firebase.json` seul ne connecte pas le SDK.

Pour un Hub situé sur un autre hôte, définissez `vuefire.emulators.host` avec son nom d’hôte. Le navigateur comme le serveur doivent pouvoir joindre les adresses des services signalées. Pour désactiver la connexion automatique, définissez `vuefire.emulators` à `false`.

## Tests en mode production %{#Production-mode-tests}%

Pour tester de façon isolée un build de production, définissez `VUEFIRE_EMULATORS=true` avant le build et gardez les émulateurs en marche pendant tout le test. Par exemple, dans un shell POSIX où la CLI Firebase est installée :

```sh
firebase emulators:exec --project demo-vuefire --only firestore \
  "VUEFIRE_EMULATORS=true npm run build"
```

Cette commande arrête l’émulateur après le build. Pour tester le serveur en cours d’exécution, lancez ensemble votre build et votre script de test dans `emulators:exec`. Seule la chaîne exacte `true` active ce mode. Un `emulators: false` explicite est prioritaire. Refaites un build sans cette variable avant de déployer.

Consultez les [variables d’environnement](./environment-variables.md#Debugging-utilities) pour modifier les ports et [App Check](./app-check.md#Debug-Tokens) pour le développement local.
