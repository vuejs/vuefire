---
description: Passez à nuxt-vuefire 1.3 avec VueFire 3.4 et vérifiez la version de Node.js requise, la configuration du module et le rendu côté serveur.
---

# Passer à Nuxt VueFire 1.3 %{#Upgrade-to-Nuxt-VueFire-1-2}%

**Nuxt VueFire 1.3** vérifie que vous utilisez Nuxt 3.6.2 ou une version ultérieure. Mettez à jour `nuxt-vuefire` et `vuefire` ensemble. Le module 1.3 nécessite Node.js 22 ou plus récent, ainsi qu’une version stable de VueFire à partir de la 3.4.0. Vérifiez les [prérequis d’installation](./getting-started.md#Installation) pour vos environnements d’exécution en local, en CI et en déploiement.

```sh
npm install nuxt-vuefire@1.3.0 vuefire@3.4.0
```

Vous pouvez garder une version existante du SDK si elle respecte les [plages de dépendances pairs](./getting-started.md#Installation).

Si la version de Nuxt est inférieure au minimum déclaré par le module installé, Nuxt désactive VueFire et affiche « Module `vuefire` is disabled ». Un import explicite comme `import { useCurrentUser } from '#imports'` peut alors faire échouer la compilation.

Vérifiez votre application en développement et en production. Si vous utilisez Firestore, rechargez une page rendue côté serveur et vérifiez que les timestamps ont toujours leurs méthodes après l’[hydratation](./ssr.md#What-runs-where).

- Si vous utilisez des [cookies de session](./auth.md#Session-Cookie), gérez `auth/login-blocked` avant la redirection. Une nouvelle connexion ou déconnexion peut interrompre la connexion en cours pendant la préparation du cookie.
- Laissez les [gestionnaires de payload Firestore](./configuration.md#Firestore-payloads) actifs si le payload peut contenir des valeurs Firestore. Si vous utilisez uniquement Auth, vous pouvez définir `firestorePayload: false`.

## Vérifier le code qui s’exécute sur le serveur %{#Check-code-that-runs-on-the-server}%

- Appelez `useCurrentUser()` et `getCurrentUser()` dans le contexte Nuxt courant. Déplacez les appels faits au niveau du module dans le setup, un middleware ou des plugins.
- Utilisez le profil hydraté pour l’affichage. Le code qui lit un jeton d’ID ou appelle des méthodes de l’utilisateur Firebase doit attendre l’instance Auth du navigateur. Le payload utilisateur du SSR ne contient plus de jetons ni la clé d’API.
- Si vous gérez le SSR manuellement en dehors de Nuxt, consultez les [notes de migration de VueFire 3.3](https://github.com/vuejs/vuefire/blob/v3.3.0/CHANGELOG.md). Le module Nuxt fournit déjà l’application Vue pour l’isolation des requêtes.

## Vérifier les sessions et le déploiement %{#Check-sessions-and-deployment}%

1. Vérifiez que le serveur peut lire les utilisateurs Firebase Auth. Les [vérifications de révocation de session](./auth.md#Session-Cookie) sont activées par défaut.
2. Si vous traitez vous-même les réponses de `/api/__session`, adaptez vos contrôles lors de la migration depuis la version 1.1. Depuis Nuxt VueFire 1.2, le serveur renvoie `401` (auparavant `301`) pour les jetons d’identité de plus de cinq minutes et `500` (auparavant `401`) en cas d’échec de la création du cookie. Les requêtes du navigateur doivent envoyer du JSON de même origine. Derrière un proxy inverse, transmettez `X-Forwarded-Host` et `X-Forwarded-Proto` pour que la [vérification de l’origine](./auth.md#Check-the-session-endpoint) voie l’hôte public.
3. Rechargez une page authentifiée et vérifiez la présence de `Cache-Control: private, no-store`. Déconnectez-vous et rechargez de nouveau pour confirmer que les données privées ont disparu.
4. Dans les tests privés en mode production, remplacez `VUEFIRE_EMULATORS=1` par `VUEFIRE_EMULATORS=true`. Retirez cette variable pour le déploiement. Les builds de production ignorent les paramètres de débogage d’App Check.

Pour l’historique complet des versions, consultez le [changelog de Nuxt VueFire](https://github.com/vuejs/vuefire/blob/nuxt-vuefire%401.3.0/packages/nuxt/CHANGELOG.md).
