---
description: Diagnostiquez dans VueFire les résultats vides, les lectures refusées, les problèmes de connexion et d’hydratation à l’aide d’un petit exemple local.
---

# Dépanner VueFire %{#Troubleshoot-VueFire}%

Commencez avec un petit composant et un enregistrement connu. Reproduisez le problème avec les [émulateurs locaux](/fr/cookbook/prototyping.md) ou un projet de test avant de modifier les règles ou les identifiants.

## Une liste est vide %{#A-list-is-empty}%

1. Vérifiez d’abord `pending` et `error`. Un tableau vide peut signifier que la première lecture est encore en cours ou que l’accès a été refusé. Consultez [les états de chargement](/fr/cookbook/loading-state.md).
2. Vérifiez l’ID du projet et la base de données. Une collection Firestore nommée `todos` et un chemin Realtime Database nommé `todos` sont deux sources différentes.
3. Comparez la requête avec un enregistrement que vous avez le droit de lire. Un filtre booléen sur `false` exclut la chaîne `"false"` et les champs absents. Vérifiez si l’erreur Firebase mentionne des index nécessaires.

## Une écriture disparaît %{#A-write-disappears}%

Modifier une ref Vue n’enregistre pas les données dans Firebase. Utilisez une [écriture du SDK](./writing-data.md) et attendez sa promesse. Une écriture rejetée peut apparaître brièvement dans un écouteur local avant que Firebase ne l’annule. Gérez l’erreur d’écriture séparément de l’erreur de lecture.

## La navigation affiche le document précédent %{#Navigation-shows-the-previous-document}%

Créer une référence de document une seule fois fige le paramètre de route courant. Passez une ref calculée ou un getter à la liaison pour qu’elle puisse se réabonner. Renvoyez `null` tant que l’ID n’est pas disponible. Consultez [Changer d’abonnement](./realtime-data.md#Switch-subscriptions).

## L’authentification disparaît au rechargement %{#Authentication-is-missing-on-reload}%

Installez `VueFireAuth()` avant la première navigation. Attendez `getCurrentUser()` avant de décider d’une redirection. Un serveur ne peut pas lire l’état Auth local du navigateur. Avec Nuxt, vérifiez les [cookies de session](/fr/nuxt/auth.md#Session-Cookie).

## Le HTML du serveur diffère de celui du navigateur %{#Server-HTML-differs-from-the-browser}%

Vérifiez que chaque requête possède sa propre application Vue, que le client restaure l’état avant le montage et que les requêtes utilisent des [clés SSR distinctes](./ssr.md#Manual-SSR-keys). Ne gardez pas de données privées dans une ref partagée au niveau du module.

## Un fichier ne se télécharge pas %{#A-file-does-not-download}%

Vérifiez `storageBucket`, le chemin de l’objet (majuscules comprises) et les autorisations de lecture de l’utilisateur. Si vous avez remplacé l’objet en dehors de l’application, appelez `refresh()` sur la [liaison d’URL](./storage.md#Downloading-Files).

## Signaler un problème reproductible %{#Report-a-reproducible-problem}%

Indiquez les versions de Vue, de VueFire, de Firebase et, le cas échéant, de Nuxt, le plus petit composant qui reproduit le problème, le mode de rendu et le résultat attendu. Retirez les données privées, les jetons et les identifiants de compte de service avant d’[ouvrir une issue](https://github.com/vuejs/vuefire/issues).
