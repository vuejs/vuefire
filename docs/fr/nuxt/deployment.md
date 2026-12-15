---
description: Choisissez entre un hébergement statique et un serveur pour votre application Nuxt, et configurez l’accès à Firebase pour l’environnement de déploiement.
---

# Déployer une application Nuxt %{#Deploy-a-Nuxt-app}%

Choisissez un mode de déploiement selon le moment où chaque page a besoin des données Firebase. L’hébergement statique convient aux pages publiques et à l’accès à Firebase depuis le navigateur. Le rendu côté serveur personnalisé et `/api/__session` nécessitent un serveur Nuxt en cours d’exécution.

| Ce dont vous avez besoin | Par où commencer |
| --- | --- |
| Des pages publiques générées au moment du build | [Hébergement statique](#Static-hosting) |
| Une application monopage qui lit Firebase dans le navigateur | [Déploiement côté client uniquement](#Client-only-app) |
| Une réponse initiale différente pour chaque visiteur | [Déploiement sur un serveur](#Server-deployment) |
| Des pages publiques et privées dans une même application | [Règles de route](#Route-Rules) |

<a id="Spark-plan"></a>

## Hébergement statique %{#Static-hosting}%

Générez l’application et faites pointer votre hébergeur vers `.output/public`.

```sh
npx nuxt generate
```

Les pages prérendues contiennent les données disponibles au moment du build. Réservez-les au contenu public. VueFire peut écouter les changements ultérieurs une fois que le navigateur a hydraté la page.

Pour [Firebase Hosting](https://firebase.google.com/docs/hosting/quickstart), configurez le répertoire public dans `firebase.json`. Vérifiez le projet et le site sélectionnés avant de publier. Pour ne déployer que Hosting, utilisez `firebase deploy --only hosting`. Consultez l’[exemple pour le forfait Spark](https://github.com/posva/nuxt--vuefire-example-spark-plan).

### Application côté client uniquement %{#Client-only-app}%

Définissez `ssr: false` dans `nuxt.config.ts` et lancez `npx nuxt generate`. Configurez l’hébergeur pour qu’il serve `index.html` pour les routes côté client, afin qu’une visite directe sur une URL imbriquée fonctionne. Sur un hébergement purement statique, utilisez Auth dans le navigateur sans cookies de session.

<a id="Blaze-plan"></a>

## Déploiement sur un serveur %{#Server-deployment}%

Pour un [serveur Node](https://nuxt.com/docs/4.x/getting-started/deployment), utilisez Node.js 22 ou plus récent. Configurez l’[environnement](./environment-variables.md) avant le build. Avec le preset Node par défaut, prévisualisez le résultat en local.

```sh
npm run build
node .output/server/index.mjs
```

Sur **Firebase App Hosting**, suivez le [guide de déploiement sur Firebase de Nuxt](https://nuxt.com/deploy/firebase). Pour les plugins serveur qui utilisent le compte de service d’exécution, définissez `vuefire.useRole: true` et vérifiez les autorisations du compte. Testez la [création de session](./auth.md#Check-the-session-endpoint) sur l’origine déployée.

### Firebase Hosting avec Cloud Functions %{#Firebase-Hosting-with-Cloud-Functions}%

Si vous hébergez le serveur dans Cloud Functions, utilisez le preset Nitro pour Firebase et configurez des réécritures Hosting vers votre fonction. Suivez les [instructions du preset Nuxt](https://nuxt.com/deploy/firebase) pour les chemins de sortie, la région et l’environnement d’exécution. Consultez l’[exemple pour le forfait Blaze](https://github.com/posva/nuxt--vuefire-example-blaze-plan).

```sh
npx nuxt build --preset=firebase
```

### Preset Nitro personnalisé %{#Custom-Nitro-Preset}%

Si votre projet fournit un point d’entrée personnalisé, sélectionnez ce preset dans `nitro.preset` au lieu de passer `--preset=firebase`. Vérifiez que le nom de la fonction exportée correspond à votre réécriture Hosting. Construisez et testez ce preset précis avant de déployer.

## Règles de route %{#Route-Rules}%

Ne prérendez une page publique que si tous les visiteurs doivent voir le même contenu initial. Laissez les routes personnalisées sur le serveur avec vérification de session, ou effectuez leur rendu dans le navigateur.

```ts
export default defineNuxtConfig({
  routeRules: {
    '/about': { prerender: true },
    '/dashboard/**': { ssr: false },
  },
})
```

## Vérifier une version publiée %{#Verify-a-release}%

- Ouvrez directement une URL publique et vérifiez que la première réponse contient le contenu attendu.
- Connectez-vous et rechargez une route protégée. Vérifiez que les réponses authentifiées portent `Cache-Control: private, no-store` et que votre proxy le respecte.
- Déconnectez-vous et revenez sur cette route. Vérifiez qu’elle redirige ou affiche le contenu pour les utilisateurs déconnectés.
- Vérifiez qu’il s’agit du bon projet Firebase et que le build déployé ne contient ni adresse d’émulateur ni jeton de débogage App Check.
