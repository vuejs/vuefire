---
description: Enregistrez VueFireAuth, connectez et déconnectez les utilisateurs, lisez l’utilisateur Firebase courant et protégez les routes de Vue Router.
---

# Authentification Firebase %{#Firebase-Authentication}%

Utilisez `VueFireAuth()` pour suivre l’utilisateur connecté et les méthodes de Firebase Auth pour modifier la session. Avec Nuxt, [activez Auth dans le module](/fr/nuxt/auth.md) et utilisez les helpers qui tiennent compte de la requête.

## Installation %{#Installation}%

Activez un fournisseur de connexion dans Firebase Authentication. Dans une application Vue 3, ajoutez le module Auth lorsque vous [enregistrez VueFire](./getting-started.md#Setup).

```js
// src/main.js
import { createApp } from 'vue'
import { VueFire, VueFireAuth } from 'vuefire'
import { firebaseApp } from './firebase'
import App from './App.vue'

const app = createApp(App)
app.use(VueFire, { firebaseApp, modules: [VueFireAuth()] })
app.mount('#app')
```

## Instance Auth %{#Auth-instance}%

Utilisez `useFirebaseAuth()` dans le setup pour accéder à Auth. Elle renvoie `null` côté serveur. Lancez les méthodes de connexion du navigateur à partir d’une action de l’utilisateur.

### Fournisseurs %{#Providers}%

Pour la [connexion avec Google](https://firebase.google.com/docs/auth/web/google-signin), activez le fournisseur Google et autorisez le domaine de votre site. Ce composant utilise une fenêtre pop-up.

```vue
<script setup>
import { ref } from 'vue'
import { GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth'
import { useCurrentUser, useFirebaseAuth } from 'vuefire'

const auth = useFirebaseAuth()
const user = useCurrentUser()
const message = ref('')

async function toggleSession() {
  if (!auth) return
  message.value = ''
  try {
    if (user.value) await signOut(auth)
    else await signInWithPopup(auth, new GoogleAuthProvider())
  } catch {
    message.value = 'Could not update your session. Please try again.'
  }
}
</script>

<template>
  <p v-if="user === undefined">Checking sign-in…</p>
  <template v-else>
    <p v-if="user">Hello {{ user.displayName || user.email || user.uid }}</p>
    <button @click="toggleSession">{{ user ? 'Sign out' : 'Sign in with Google' }}</button>
  </template>
  <p v-if="message" role="alert">{{ message }}</p>
</template>
```

Pour les redirections, importez `signInWithRedirect` et `getRedirectResult` depuis `firebase/auth`. Lancez la redirection dans le gestionnaire de clic et lisez son résultat au retour du navigateur. Consultez les [recommandations de Firebase sur les redirections](https://firebase.google.com/docs/auth/web/redirect-best-practices).

## Utilisateur courant %{#Current-User}%

`useCurrentUser()` renvoie une ref. Utilisez `user.value` en JavaScript et `user` directement dans les templates.

| Valeur | Que faut-il afficher ? |
| --- | --- |
| `undefined` | Firebase est encore en train de déterminer la session initiale. |
| `null` | Aucun utilisateur n’est disponible pour cette application. Proposez la connexion. |
| Un objet utilisateur | Utilisez `uid` pour l’identité et `displayName` ou `email` comme libellé. |

Utilisez l’[utilisateur courant comme source réactive](./realtime-data.md#Switch-subscriptions) pour démarrer et arrêter des écouteurs lorsque le compte change.

<!-- next -->
Sur `main` (fonctionnalité prévue pour VueFire 3.5, pas encore publiée), `VueFireAuth()` supprime aussi les données conservées par VueFire lors d’une déconnexion ou d’un changement de compte. Les nouveaux composants ne démarrent donc plus avec elles. Le cache propre à Firestore n’est pas vidé. Un nouvel écouteur peut encore en recevoir des documents du compte précédent avant la réponse du serveur.

Avec votre propre SSR, si le serveur a généré la page pour un utilisateur connecté, transmettez cet utilisateur à `VueFireAuth(initialUser)` côté client. Pour un locataire fixe, utilisez `VueFireAuth({ tenantId, initialUser })`. VueFire supprime ses données en cache si le locataire configuré exclut l’utilisateur ou si la session du navigateur ne correspond pas. Restaurez l’état du rendu initial avec `useSSRInitialState()` avant de fournir un état de remplacement, car VueFire peut écarter le premier payload si la session ne correspond pas. Envoyez un objet simple avec son `uid`, son `tenantId` et les champs affichés par la page, comme `displayName`, car le résultat de `createServerUser()` ne peut pas être sérialisé. Nuxt s’en charge pour vous.

Utilisez `:key="JSON.stringify(user ? [user.tenantId ?? null, user.uid] : null)"` pour monter à nouveau les composants qui affichent les données du compte quand l’utilisateur change de compte. La clé change aussi lorsque deux locataires utilisent le même UID.
<!-- end -->

### Attendre le chargement de l’utilisateur %{#Wait-for-the-user-to-be-loaded}%

Dans le navigateur, gardez `VueFireAuth()` pour suivre la connexion. Passer `app` à la garde ne transmet pas la session au serveur. En SSR, créez une application Vue et un routeur par requête. Côté serveur, installez VueFire **sans** `VueFireAuth()` pour éviter que son écouteur ne remplace l’utilisateur vérifié. Installez `firebase-admin`, configurez les identifiants Admin et utilisez un [cookie de session Firebase](https://firebase.google.com/docs/auth/admin/manage-cookies) nommé `__session`.

À partir de **VueFire 3.4**, `consola` est installé automatiquement.

Si vous utilisez `vuefire/server` avec les versions **3.1.9 à 3.3.0** de VueFire, installez `consola` séparément.

Pour cet exemple personnalisé, servez l’application, les routes SSR et `/api/session` directement depuis le même serveur HTTPS afin qu’il reçoive `__session` et le cookie d’identification du navigateur. Les réécritures de [Firebase Hosting](https://firebase.google.com/docs/hosting/manage-cache#using_cookies) vers Cloud Functions ou Cloud Run ne transmettent que `__session`. Cette configuration à deux cookies y est donc incompatible.

Tous les onglets partagent `__session`. Utilisez la persistance locale d’Auth pour garder le même compte dans tous les onglets. N’utilisez pas `browserSessionPersistence` avec ce flux SSR.

L’exemple de fenêtre contextuelle ci-dessus concerne uniquement le navigateur. En SSR, remplacez les appels de connexion et de déconnexion par les fonctions suivantes et passez un jeton CSRF fourni par votre serveur. Gardez la session du navigateur ouverte après l’échange du cookie pour que `VueFireAuth()` et la garde côté client reconnaissent l’utilisateur. Attendez la fin des deux étapes avant de naviguer. En cas d’échec, affichez une erreur et proposez de réessayer. Si la création du cookie échoue après la connexion, proposez un bouton distinct qui rappelle `signInWithSession` avec l’utilisateur actuel. Le bouton à bascule le déconnecterait.

Si `__session` expire alors que le navigateur reste connecté, utilisez le même bouton pour demander un nouveau cookie sans rouvrir la fenêtre de connexion. Lors d’une déconnexion explicite, enregistrez son heure sur le serveur et exigez une valeur `auth_time` vérifiée postérieure à cette heure avant d’émettre un autre cookie. Un autre onglet peut encore avoir l’utilisateur en cache.

Si le serveur exige une connexion plus récente, proposez un bouton qui appelle `signInWithSession(auth, csrfToken, true)`. Le renouvellement du jeton d’identité seul ne change pas `auth_time`. Firebase mesure le temps en secondes entières. Si la connexion et la déconnexion ont le même horodatage, conservez la comparaison stricte et réessayez de vous authentifier à la seconde suivante.

Dans chaque onglet, gardez le même verrou exclusif jusqu’à la réception du cookie et la fin de la mise à jour d’Auth dans le navigateur. Une deuxième action échoue immédiatement et peut être retentée. Cet exemple nécessite l’API Web Locks et `AbortSignal.timeout()` dans un contexte sécurisé. En cas de dépassement du délai, obtenez un nouveau jeton CSRF avant de réessayer, car le serveur a peut-être déjà enregistré la modification.

```js
// client/session.js
import { GoogleAuthProvider, reauthenticateWithPopup, signInWithPopup, signOut } from 'firebase/auth'

async function updateCookie(idToken, csrfToken) {
  const response = await fetch('/api/session', {
    method: 'POST',
    signal: AbortSignal.timeout(10_000),
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
    body: JSON.stringify({ idToken }),
  })
  if (!response.ok) throw new Error('Could not update the server session')
}

function withSessionLock(action) {
  return navigator.locks.request('vuefire-session', { ifAvailable: true }, (lock) => {
    if (!lock) throw new Error('A session change is in progress')
    return action()
  })
}

export async function signInWithSession(auth, csrfToken, reauthenticate = false) {
  return withSessionLock(async () => {
    const provider = new GoogleAuthProvider()
    let user = auth.currentUser
    if (!user || user.tenantId !== auth.tenantId) {
      user = (await signInWithPopup(auth, provider)).user
    } else if (reauthenticate) {
      await reauthenticateWithPopup(user, provider)
    }
    await updateCookie(await user.getIdToken(reauthenticate), csrfToken)
  })
}

export async function signOutWithSession(auth, csrfToken) {
  return withSessionLock(async () => {
    await updateCookie(null, csrfToken)
    await signOut(auth)
  })
}
```

Implémentez `POST /api/session` dans votre application. Vérifiez l’origine de la requête et le jeton CSRF. Pour un jeton d’identité vérifié issu d’une connexion récente, créez un cookie de session avec le SDK Admin et définissez `__session` avec `HttpOnly`, `Secure`, `SameSite=Lax` et `Path=/`. Pour `idToken: null`, faites expirer le même cookie avec `Max-Age=0` en conservant le chemin et le domaine. Ne confirmez le succès qu’après la création ou la suppression du cookie.

Désactivez les deux actions pendant la requête. Pour éviter qu’une réponse tardive ne rétablisse la session, conservez un identifiant opaque du navigateur dans un cookie `HttpOnly` distinct après la déconnexion. Liez le jeton CSRF à cet identifiant et à une version côté serveur. En une seule opération atomique, vérifiez puis incrémentez la version et enregistrez l’empreinte du nouveau cookie `__session` pour cet identifiant et cette version. Effacez l’empreinte à la déconnexion. Refusez les requêtes obsolètes et obtenez un nouveau jeton CSRF avant la prochaine action. Avant `installServerAuth`, le middleware doit ignorer tout cookie dont l’empreinte ne correspond pas à la valeur actuelle pour ce navigateur.

Dans le point d’entrée serveur, récupérez l’utilisateur vérifié pour chaque requête.

```js
// server/auth.js
import { getAuth } from 'firebase-admin/auth'
import { VueFire } from 'vuefire'
import {
  AUTH_COOKIE_NAME,
  createServerUser,
  decodeSessionCookie,
  ensureAdminApp,
  VueFireAuthServer,
} from 'vuefire/server'

export async function installServerAuth(app, firebaseApp, cookies) {
  app.use(VueFire, { firebaseApp })
  const admin = ensureAdminApp()
  const claims = await decodeSessionCookie(cookies[AUTH_COOKIE_NAME], admin)
  const user = claims ? createServerUser(await getAuth(admin).getUser(claims.uid)) : null
  VueFireAuthServer(firebaseApp, app, user)
}
```

Dans le point d’entrée serveur asynchrone, appelez `await installServerAuth(app, firebaseApp, cookies)` avec les cookies analysés de la requête avant d’enregistrer la garde ou de lancer la navigation. Si le cookie est absent ou invalide, l’utilisateur vaut `null`. La garde dispose ainsi de l’utilisateur VueFire. Le SDK web Firebase reste déconnecté sur le serveur.

`getCurrentUser()` attend que l’état initial soit déterminé. Enregistrez une garde Vue Router après avoir installé VueFire et avant `app.use(router)`, pour qu’elle couvre la première navigation. L’exemple suppose un routeur configuré et une page publique `/login`. Passez l’application Vue créée pour cette requête afin que la garde retrouve la bonne application Firebase même sans contexte d’injection.

```js
import { getCurrentUser } from 'vuefire'

router.beforeEach(async (to) => {
  if (!to.meta.requiresAuth) return
  const user = await getCurrentUser(undefined, app)
  if (!user) return '/login'
})
```

Une garde s’exécute lors de la navigation. Pour réagir à une déconnexion sur une page déjà ouverte, surveillez `useCurrentUser()` depuis cette page ou depuis un layout. Faites respecter les autorisations sur les données avec les [Firebase Security Rules](https://firebase.google.com/docs/rules).

## Personnaliser les dépendances d’Auth %{#Customize-Auth-dependencies}%

Remplacez `VueFireAuth()` dans le tableau des modules par `VueFireAuthWithDependencies()` si vous devez contrôler la persistance ou le résolveur de pop-up. Par exemple, pour garder une session navigateur limitée à un onglet, importez ces dépendances et utilisez `authModule` dans le tableau.

Réservez cet exemple à l’authentification côté client. Si les comptes diffèrent selon les onglets, le cookie partagé peut amener le serveur à afficher les données d’un autre utilisateur.

```js
import { VueFireAuthWithDependencies } from 'vuefire'
import { browserPopupRedirectResolver, browserSessionPersistence } from 'firebase/auth'

const authModule = VueFireAuthWithDependencies({
  dependencies: {
    persistence: [browserSessionPersistence],
    popupRedirectResolver: browserPopupRedirectResolver,
  },
})
```

Consultez les [dépendances de Firebase Auth](https://firebase.google.com/docs/auth/web/custom-dependencies) pour les autres environnements.

## Choisir un locataire Auth %{#Choose-an-Auth-tenant}%

Avec VueFire 3.4, définissez `auth.tenantId = 'tenant-a'` dans le navigateur avant la connexion, y compris après chaque rechargement. Modifier `tenantId` laisse `auth.currentUser` connecté. Pour isoler les sessions enregistrées, utilisez [une application Firebase portant un nom distinct](https://docs.cloud.google.com/identity-platform/docs/multi-tenancy-authentication) par locataire et un seul locataire par instance Auth.

Pour le SSR, lisez `tenantId` dans la configuration du serveur. Utilisez `const tenantAuth = getAuth(admin).tenantManager().authForTenant(tenantId)` pour vérifier les jetons d’identité, créer et vérifier les cookies de session et appeler `getUser(uid)`. Ne vous rabattez jamais sur un compte du projet ayant le même UID. Isolez les cookies `__session`, par exemple en utilisant un hôte distinct par locataire.

Avec VueFire 3.4, remplacez les déclarations de `claims` et de `user` dans `installServerAuth()`. Vérifiez le cookie avec `tenantAuth.verifySessionCookie(cookie, true)` et chargez l’utilisateur avec `tenantAuth.getUser(claims.uid)`. Si le cookie manque ou si la vérification échoue, définissez `user` sur `null` et ignorez la recherche.

<!-- next -->
Sur `main` (fonctionnalité prévue pour VueFire 3.5, pas encore publiée), indiquez le locataire lors de l’enregistrement de VueFire dans le navigateur.

```js
app.use(VueFire, {
  firebaseApp,
  modules: [VueFireAuth({ tenantId: 'tenant-a' })],
})
```

`VueFireAuth(initialUser)` fonctionne toujours. Avec `VueFireAuthWithDependencies()`, passez `tenantId` au même niveau que `dependencies`. Si l’utilisateur initial ou restauré relève d’un autre locataire ou n’en a aucun, `useCurrentUser().value` vaut `null`. VueFire conserve la session du SDK. Vérifiez donc `auth.currentUser?.tenantId` avant d’utiliser un compte déjà connecté dans le SDK.

Sur `main`, `decodeSessionCookie()` rejette les cookies d’un locataire si vous ne précisez pas son identifiant. Dans la fonction `installServerAuth()` ci-dessus, remplacez les déclarations de `claims` et `user` par les lignes suivantes.

```js
const tenantId = 'tenant-a'
const tenantAuth = getAuth(admin).tenantManager().authForTenant(tenantId)
const claims = await decodeSessionCookie(cookies[AUTH_COOKIE_NAME], admin, true, tenantId)
const user = claims ? createServerUser(await tenantAuth.getUser(claims.uid)) : null
```
<!-- end -->
