---
description: Activez Firebase Authentication dans Nuxt et utilisez des cookies de session pour identifier les utilisateurs connectés pendant le rendu côté serveur.
---

# Authentification dans Nuxt %{#Authentication-in-Nuxt}%

Utilisez `auth: true` pour suivre la connexion. Pour identifier les utilisateurs lors du rendu côté serveur, configurez [les identifiants du SDK Admin](./getting-started.md#Configuring-the-Admin-SDK) ou lancez les [émulateurs](./emulators.md).

Avec `nuxt-vuefire` 1.3, sans ces éléments, le serveur effectue un rendu anonyme et la connexion fonctionne dans le navigateur.

Si une requête directe vers une page privée doit aussi identifier l’utilisateur, [activez les cookies de session](#Session-Cookie). Gardez la configuration web de Firebase décrite dans [Premiers pas](./getting-started.md#Configuration).

```ts
export default defineNuxtConfig({
  modules: ['nuxt-vuefire'],
  vuefire: {
    config: { /* les paramètres de votre application web Firebase */ },
    auth: true,
  },
})
```

## Connexion et déconnexion %{#Sign-in-and-sign-out}%

Activez Google comme fournisseur dans Firebase Authentication et ajoutez le domaine de votre application aux domaines autorisés. Utilisez l’[émulateur Auth](./emulators.md) pour essayer le parcours en local. Le module importe automatiquement les helpers utilisateur. Importez les méthodes de connexion depuis `firebase/auth`.

```vue
<script setup>
import { GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth'

const auth = useFirebaseAuth()
const user = useCurrentUser()
const message = ref('')

async function toggleSession() {
  if (!auth) return
  message.value = ''
  try {
    if (user.value) {
      await signOut(auth)
    } else {
      await signInWithPopup(auth, new GoogleAuthProvider())
    }
  } catch {
    message.value = 'Could not update your session. Please try again.'
  }
}
</script>

<template>
  <p v-if="user">Signed in as {{ user.displayName || user.email || user.uid }}</p>
  <button @click="toggleSession">{{ user ? 'Sign out' : 'Sign in with Google' }}</button>
  <p v-if="message" role="alert">{{ message }}</p>
</template>
```

`useFirebaseAuth()` renvoie `null` côté serveur. Utilisez `useCurrentUser()` pour les données de profil réactives. Pendant l’hydratation, le profil initial contient des champs comme `uid` et `displayName`. Attendez que Firebase Auth soit prêt dans le navigateur avant d’appeler des méthodes qui nécessitent un utilisateur Firebase complet.

## Protéger une route %{#Protect-a-route}%

`getCurrentUser()` attend l’état Auth initial. Utilisez l’import automatique de Nuxt dans un composant, un plugin ou un middleware de route pour que le serveur lise la requête courante. En dehors de ces contextes, appelez-le dans `nuxtApp.runWithContext()`.

Pour une application SSR, activez les [cookies de session](#Session-Cookie) avant d’utiliser ce middleware. Avec une authentification uniquement côté navigateur, utilisez-le sur des routes rendues côté client. Créez `app/middleware/auth.ts` (`middleware/auth.ts` avec Nuxt 3).

```ts
export default defineNuxtRouteMiddleware(async () => {
  const user = await getCurrentUser()
  if (!user) return navigateTo('/login')
})
```

Appliquez le middleware à une page privée, par exemple `app/pages/account.vue`. Laissez la page de connexion publique pour éviter une boucle de redirection.

```vue
<script setup>
definePageMeta({ middleware: ['auth'] })
const user = useCurrentUser()
</script>

<template>
  <p v-if="user">Account {{ user.uid }}</p>
</template>
```

Le middleware contrôle la navigation. Faites respecter l’accès aux données avec les [Firebase Security Rules](https://firebase.google.com/docs/rules) et vérifiez les autorisations séparément dans les endpoints serveur. Pour gérer une déconnexion alors qu’une page privée est déjà ouverte, surveillez l’utilisateur dans le setup de la page.

```ts
watch(user, (current, previous) => {
  if (previous && !current) return navigateTo('/login')
})
```

### Redirection au rechargement de la page %{#Redirects-on-reload}%

Si `<NuxtLink>` ouvre `/account` mais que vous êtes redirigé vers `/login` lorsque vous rechargez la page ou ouvrez directement son URL, vérifiez les `routeRules` dans `nuxt.config.ts`. Lors du prérendu, Nuxt exécute le middleware pendant la compilation, sans session utilisateur. Le HTML généré peut donc contenir la redirection même si les cookies de session sont activés.

Excluez chaque route protégée du prérendu. Par défaut, `nuxt generate` peut suivre un lien vers `/account` et effectuer le prérendu de la page même sans la règle `'**': { prerender: true }`.

- Pour le **SSR**, utilisez `'/account': { prerender: false }`. Il faut un serveur Nuxt actif avec [l’Admin SDK configuré et les cookies de session activés](#Session-Cookie).
- Si vous utilisez **Auth uniquement dans le navigateur**, indiquez `'/account': { prerender: false, ssr: false }`. Sur un hébergement statique, ajoutez une règle de réécriture pour que les requêtes vers `/account` reçoivent le fichier `200.html` généré par Nuxt. Réservez `index.html` aux [applications entièrement rendues côté client](./deployment.md#Client-only-app).

## Personnaliser les dépendances d’Auth %{#Customizing-your-Auth-dependencies}%

```ts
export default defineNuxtConfig({
  vuefire: {
    // Gardez ici la configuration de votre application web.
    auth: {
      enabled: true,
      persistence: ['browserSession'],
    },
  },
})
```

- `persistence` vaut `['indexedDBLocal', 'browserLocal']` par défaut. Utilisez `browserSession` pour une persistance limitée à l’onglet, ou `inMemory` pour éviter tout stockage persistant dans le navigateur.
- `popupRedirectResolver` vaut `'browser'` par défaut. Ne le définissez à `false` que si vous n’utilisez ni la connexion par pop-up ni la connexion par redirection.
- `errorMap` vaut `'debug'` en développement et `'prod'` en production par défaut. Définissez-le à `false` pour omettre la table d’erreurs explicite.

Consultez les [dépendances de Firebase Auth](https://firebase.google.com/docs/auth/web/custom-dependencies) pour les options sous-jacentes du SDK.

## Cookie de session %{#Session-Cookie}%

Activez le SSR et [configurez l’Admin SDK](./getting-started.md#Configuring-the-Admin-SDK). Le compte de service doit avoir l’autorisation de lire les utilisateurs Auth et de créer des cookies de session. Si vous utilisez la signature à distance, activez l’API IAM Service Account Credentials et accordez l’autorisation de signature appropriée, comme décrit dans le [guide de Firebase sur les jetons personnalisés](https://firebase.google.com/docs/auth/admin/create-custom-tokens#iam_api_not_enabled).

```ts
export default defineNuxtConfig({
  vuefire: {
    // Gardez ici la configuration de votre application web et les paramètres de l'Admin SDK.
    auth: { enabled: true, sessionCookie: true },
  },
})
```

Le module envoie un nouveau jeton d’ID à `/api/__session` par une requête POST et stocke la session obtenue dans le cookie `__session`. À la requête de page suivante, le serveur vérifie le cookie avant le rendu. Déconnectez-vous pour l’effacer.

<!-- next -->
**Locataires Auth sur `main` (fonctionnalité non publiée, prévue pour Nuxt VueFire 1.4 et VueFire 3.5).** Nuxt VueFire 1.3 vérifie les cookies au niveau du projet. Si vous utilisez des sessions de locataire avec VueFire 3.4, mettez à jour les deux paquets ensemble. Si vous mettez à jour uniquement Core, le serveur peut afficher la page en mode invité lors du SSR même si l’utilisateur est connecté.

Définissez un `tenantId` fixe par déploiement dans `nuxt.config.ts`. Le navigateur et le serveur l’utilisent pour la connexion et la vérification des sessions. Ne tirez jamais l’identifiant du locataire d’une requête du client. Utilisez un hôte distinct par locataire et limitez `__session` à cet hôte.

Les cookies de session nécessitent que l’application Web et le SDK Admin utilisent le même projet Firebase à l’exécution. Si `config.projectId` et `admin.options.projectId` diffèrent après application des variables d’environnement, le serveur refuse de créer la session et affiche la page en mode visiteur. Si `admin.options.projectId` est absent, vérifiez aussi le projet fourni par `FIREBASE_CONFIG`.

```ts
export default defineNuxtConfig({
  vuefire: {
    // Gardez ici la configuration de votre application web et les paramètres de l'Admin SDK.
    auth: { tenantId: 'tenant-a', sessionCookie: true },
  },
})
```

Omettez `sessionCookie` si la connexion se fait uniquement dans le navigateur. Sans `tenantId`, le serveur accepte uniquement les sessions du projet. Si Firebase restaure un utilisateur qui ne relève pas du locataire configuré, `useCurrentUser().value` vaut `null`, même si le SDK maintient la session ouverte. Vérifiez `auth.currentUser?.tenantId` avant d’utiliser directement l’utilisateur du SDK.

Si vous supprimez `tenantId` sur le même hôte, `useCurrentUser()` peut encore renvoyer l’utilisateur de l’ancien locataire dans le navigateur alors que le serveur le traite comme un visiteur. Vérifiez aussi le locataire dans le middleware.

Avant de modifier ou de supprimer `tenantId` ou de déconnecter un utilisateur anonyme, [associez un identifiant de connexion](https://firebase.google.com/docs/auth/web/anonymous-auth) à son compte dans le locataire d’origine avec `await linkWithCredential(user, credential)`. Attendez que l’association réussisse avant de le déconnecter. Pour vous reconnecter, utilisez la valeur d’origine de `tenantId`. Si vous l’avez déjà modifiée ou supprimée, rétablissez la valeur d’origine avant l’association ou la reconnexion. L’association ne transfère aucune donnée vers un autre locataire.

Après une redirection, Firebase peut connecter l’utilisateur avant que le serveur ne définisse le cookie de session. En cas d’échec ou de dépassement du délai, Nuxt interrompt le démarrage. L’utilisateur peut rester connecté dans le navigateur alors que le serveur affiche la page en mode visiteur ou avec la session précédente. Vérifiez le point de terminaison de session, puis rechargez la page pour réessayer.

Si une redirection échoue et que Firebase revient au mode visiteur, Nuxt supprime la session utilisée pour le rendu SSR uniquement si le cookie est inchangé. Si possible, placez le point de terminaison de session sous le chemin du cookie. Sinon, laissez Nuxt traiter la requête `POST` interne sous le chemin de la page rendue pour vérifier et supprimer le cookie en une seule requête.

Déployez le nouveau point de terminaison de session avant le nouveau client. Un ancien serveur peut ignorer `X-VueFire-Verify-Only: 1` et définir `__session` avant que Firebase n’accepte la connexion par redirection. Le rendu côté serveur peut alors afficher un utilisateur connecté même si la connexion échoue dans le navigateur. Pour revenir en arrière, rétablissez d’abord le client précédent. Conservez le nouveau point de terminaison jusqu’à ce que tous les onglets utilisant le client plus récent aient été rechargés ou fermés.

Si les cookies de session sont activés, appelez `await signOut(auth)` avant de changer de locataire ou de passer d’un compte de locataire à un compte de projet ou inversement. Une fois que Firebase a restauré l’utilisateur dans `auth.currentUser`, VueFire bloque le changement direct avec `auth/login-blocked`. Déconnectez-vous avant d’appeler `signInWithRedirect`, car Firebase peut traiter la redirection avant de restaurer l’utilisateur. Firebase peut renvoyer l’utilisateur anonyme actuel sans tenter de nouvelle connexion.

Si un proxy inverse réserve `/api`, vous pouvez définir `auth: { sessionCookie: { endpoint: '/mint' } }` sur `main` (version non publiée). Le chemin doit commencer par `/` et est relatif à `app.baseURL` de Nuxt. Dans chaque segment, utilisez uniquement des lettres ASCII, des chiffres, des tirets bas et des traits d’union. Transmettez les requêtes sur ce chemin à Nuxt sur la même origine. Le nom et le chemin du cookie restent inchangés.

Lors du déploiement ou de l’annulation d’un changement de chemin, acheminez les requêtes `POST` des deux chemins vers le gestionnaire de session jusqu’au rechargement de tous les onglets ouverts. Les anciens clients peuvent interpréter une page HTML de secours avec le statut `200` comme une déconnexion réussie alors que le cookie de session reste en place.
<!-- end -->

Attendez la fin de chaque connexion ou déconnexion avant d’en lancer une autre.

**À partir de `nuxt-vuefire` 1.3.0**, Firebase rejette la connexion avec `auth/login-blocked` si une nouvelle connexion ou déconnexion la remplace pendant que le module prépare la requête de cookie. Le module ne peut pas annuler la connexion tant que Firebase vérifie les identifiants. Gérez cette erreur avant toute redirection.

Par défaut, le cookie utilise `secure: true`, `httpOnly: true`, `sameSite: 'lax'` et `path: '/'`. La session Firebase dure cinq jours. Passer un objet d’options avec `maxAge` en secondes ne modifie que la durée de vie du cookie dans le navigateur. Un cookie plus long ne peut pas prolonger la session Firebase.

**Les vérifications de révocation sont activées par défaut.** La vérification ajoute une recherche de l’utilisateur pour les cookies valides. Une session révoquée, un utilisateur désactivé ou supprimé, ou un échec de vérification donnent un rendu déconnecté. Définir `sessionCookie: { checkRevoked: false }` supprime cette recherche et peut laisser des sessions révoquées utilisables jusqu’à leur expiration. Les nouvelles sessions vérifient toujours la révocation. `decodeSessionCookie()` de `vuefire/server` utilise la même valeur par défaut. Consultez [la gestion des sessions de Firebase](https://firebase.google.com/docs/auth/admin/manage-cookies).

## Vérifier l’endpoint de session %{#Check-the-session-endpoint}%

Connectez-vous, rechargez une page protégée, puis déconnectez-vous. Examinez le statut de `POST /api/__session` dans le panneau réseau du navigateur. Évitez de journaliser les jetons ou les cookies.

<!-- next -->
Avec le chemin personnalisé sur `main`, vérifiez plutôt `POST /mint` ou `POST /store/mint` si `app.baseURL` vaut `/store/`.

Le client sur `main` accepte uniquement `201` pour la création du cookie et `204` pour sa suppression. Si la connexion ou la déconnexion est bloquée, rechargez l’application et réessayez.
<!-- end -->

| Statut HTTP | Signification |
| --- | --- |
| 201 | Le serveur a défini un cookie de session. |
| 204 | Le serveur a effacé le cookie lors de la déconnexion. |
| 401 | Le jeton d’ID était invalide ou a été émis il y a plus de cinq minutes. Reconnectez-vous pour obtenir un nouveau jeton. |
| 403 | Vérifiez le type de contenu JSON et les en-têtes de requête same-origin. |
| 404 | Vérifiez que le SSR, Auth, `sessionCookie` et les identifiants Admin ou la détection des émulateurs étaient activés lorsque Nuxt a construit l’application. |
| 500 | Vérifiez la configuration et les autorisations de l’Admin SDK. Les échecs de vérification inattendus conservent le cookie existant. |

Derrière un proxy inverse, transmettez l’hôte et le protocole d’origine dans `X-Forwarded-Host` et `X-Forwarded-Proto`. Le module les utilise pour comparer les origines si le navigateur omet `Sec-Fetch-Site`.
