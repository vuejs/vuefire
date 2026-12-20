---
description: Passez à nuxt-vuefire 1.2 avec VueFire 3.3 et vérifiez la version de Node.js requise, la configuration du module et le rendu côté serveur.
---

# Passer à Nuxt VueFire 1.2 %{#Upgrade-to-Nuxt-VueFire-1-2}%

<!-- next -->
Pour essayer [Nuxt VueFire 1.3 (à paraître)](./getting-started.md#Installation), suivez les étapes d’installation au lieu d’utiliser la commande de la version stable ci-dessous.
<!-- end -->

Vérifiez directement votre version de Nuxt. `nuxt-vuefire@1.2.0` déclarait Nuxt 3.1.0 comme minimum.

<!-- next -->
**Nuxt VueFire 1.3 (version à venir)** vérifie que vous utilisez Nuxt 3.6.2 ou une version ultérieure.
<!-- end -->

Si la version de Nuxt est inférieure au minimum déclaré par le module installé, Nuxt désactive VueFire et affiche « Module `vuefire` is disabled ». Un import explicite comme `import { useCurrentUser } from '#imports'` peut alors faire échouer la compilation.

Vérifiez votre application en développement et en production. Si vous utilisez Firestore, rechargez une page rendue côté serveur et vérifiez que les timestamps ont toujours leurs méthodes après l’[hydratation](./ssr.md#What-runs-where).

Mettez à jour `nuxt-vuefire` et `vuefire` ensemble. Le module 1.2 nécessite Node.js 22 ou plus récent, ainsi qu’une version stable de VueFire à partir de la 3.3.0. Vérifiez les [prérequis d’installation](./getting-started.md#Installation) pour vos environnements d’exécution en local, en CI et en déploiement.

Pour passer de la version 1.1.x à la version 1.2.0, installez les versions suivantes. Si vous utilisez déjà la version 1.2.0, ignorez cette commande.

```sh
npm install nuxt-vuefire@1.2.0 vuefire@3.3.0
```

Ces versions ajoutent la prise en charge de Firebase 13 et de Firebase Admin 14. Vous pouvez garder une version existante du SDK si elle respecte les [plages de dépendances pairs](./getting-started.md#Installation).

## Vérifier le code qui s’exécute sur le serveur %{#Check-code-that-runs-on-the-server}%

- Appelez `useCurrentUser()` et `getCurrentUser()` dans le contexte Nuxt courant. Déplacez les appels faits au niveau du module dans le setup, un middleware ou des plugins.
- Utilisez le profil hydraté pour l’affichage. Le code qui lit un jeton d’ID ou appelle des méthodes de l’utilisateur Firebase doit attendre l’instance Auth du navigateur. Le payload utilisateur du SSR ne contient plus de jetons ni la clé d’API.
- Si vous gérez le SSR manuellement en dehors de Nuxt, consultez les [notes de migration de VueFire 3.3](https://github.com/vuejs/vuefire/blob/v3.3.0/CHANGELOG.md). Le module Nuxt fournit déjà l’application Vue pour l’isolation des requêtes.

## Vérifier les sessions et le déploiement %{#Check-sessions-and-deployment}%

1. Vérifiez que le serveur peut lire les utilisateurs Firebase Auth. Les [vérifications de révocation de session](./auth.md#Session-Cookie) sont activées par défaut.
2. Mettez à jour le code qui interprète les réponses de `/api/__session`. Les jetons périmés renvoient désormais `401` et les échecs de création de cookie renvoient `500`. Les requêtes du navigateur doivent envoyer du JSON de même origine. Derrière un proxy inverse, transmettez `X-Forwarded-Host` et `X-Forwarded-Proto` pour que la [vérification de l’origine](./auth.md#Check-the-session-endpoint) voie l’hôte public.
3. Rechargez une page authentifiée et vérifiez la présence de `Cache-Control: private, no-store`. Déconnectez-vous et rechargez de nouveau pour confirmer que les données privées ont disparu.
4. Dans les tests privés en mode production, remplacez `VUEFIRE_EMULATORS=1` par `VUEFIRE_EMULATORS=true`. Retirez cette variable pour le déploiement. Les builds de production ignorent les paramètres de débogage d’App Check.

Pour l’historique complet des versions, consultez le [changelog de Nuxt VueFire](https://github.com/vuejs/vuefire/blob/nuxt-vuefire%401.2.0/packages/nuxt/CHANGELOG.md).
