---
description: Lancez les émulateurs Firestore et Realtime Database avec un projet de démonstration et connectez-y une application Vue 3 construite avec Vite.
---

# Utiliser les émulateurs Firebase avec Vue %{#Use-Firebase-emulators-with-Vue}%

Exécutez Firestore et Realtime Database en local avec un projet de démonstration. Cette recette utilise Vue 3 et Vite. Avec Nuxt, suivez la [détection automatique des émulateurs](/fr/nuxt/emulators.md).

## Démarrer un projet local %{#Start-a-local-project}%

Installez la [CLI Firebase et les prérequis des émulateurs](https://firebase.google.com/docs/emulator-suite/install_and_configure). Dans un répertoire de test, lancez `firebase init emulators` et sélectionnez Firestore, Realtime Database et l’Emulator UI. Configurez des règles de test qui permettent à votre utilisateur de test d’accéder aux chemins que vous testez. Utilisez le même ID de projet de démonstration dans la CLI et dans votre application Vue.

```sh
firebase emulators:start --project demo-vuefire --only firestore,database
```

## Connecter le SDK %{#Connect-the-SDK}%

Utilisez ce fichier à la place du `src/firebase.js` de [Premiers pas](/fr/guide/getting-started.md#Setup). Il cible uniquement le projet de démonstration. Faites correspondre les ports à ceux qu’affiche la CLI. Connectez chaque émulateur une seule fois, avant la première opération sur la base de données.

```js
import { initializeApp } from 'firebase/app'
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore'
import { connectDatabaseEmulator, getDatabase } from 'firebase/database'

export const firebaseApp = initializeApp({
  projectId: 'demo-vuefire',
  databaseURL: 'https://demo-vuefire-default-rtdb.firebaseio.com',
})

connectFirestoreEmulator(getFirestore(firebaseApp), '127.0.0.1', 8080)
connectDatabaseEmulator(getDatabase(firebaseApp), '127.0.0.1', 9000)
```

Lorsque vous intégrez cette recette dans une application existante, gardez les connexions aux émulateurs dans un point d’entrée réservé au développement. Ne déployez jamais de règles de test locales sur votre projet de production.

## Vérifier la connexion %{#Check-the-connection}%

Démarrez Vue dans un second terminal avec `npm run dev`. Ouvrez l’[exemple d’écriture](/fr/guide/writing-data.md) dans deux onglets. Ajoutez une tâche dans un onglet et regardez-la apparaître dans l’autre. Vérifiez dans l’Emulator UI que l’enregistrement se trouve dans la base de données attendue. Si le navigateur tourne sur un autre appareil, son adresse de bouclage désigne cet appareil-là.
