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
| `null` | L’utilisateur est déconnecté. Proposez la connexion. |
| Un objet utilisateur | Utilisez `uid` pour l’identité et `displayName` ou `email` comme libellé. |

Utilisez l’[utilisateur courant comme source réactive](./realtime-data.md#Switch-subscriptions) pour démarrer et arrêter des écouteurs lorsque le compte change.

### Attendre le chargement de l’utilisateur %{#Wait-for-the-user-to-be-loaded}%

Dans le navigateur, gardez `VueFireAuth()` pour suivre la connexion. Passer `app` à la garde ne transmet pas la session au serveur. En SSR, créez une application Vue et un routeur par requête. Côté serveur, installez VueFire **sans** `VueFireAuth()` pour éviter que son écouteur ne remplace l’utilisateur vérifié. Installez `firebase-admin` et `consola`, configurez les identifiants Admin et utilisez un [cookie de session Firebase](https://firebase.google.com/docs/auth/admin/manage-cookies) nommé `__session`.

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
