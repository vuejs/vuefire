---
description: Accédez aux services Firebase avec les composables VueFire et initialisez dans Vue et Nuxt les services réservés au navigateur comme Analytics.
---

# Services Firebase %{#Firebase-Services}%

Appelez un composable de service dans le setup du composant pour accéder à l’instance Firebase configurée par le plugin VueFire. Pour Auth, [activez d’abord le module Auth](./auth.md).

```vue
<script setup>
import {
  useFirebaseApp,
  useFirebaseAuth,
  useDatabase,
  useFirestore,
  useFirebaseStorage,
  // etc.
} from 'vuefire'

const firebaseApp = useFirebaseApp()
const auth = useFirebaseAuth()
const database = useDatabase()
const firestore = useFirestore()
const storage = useFirebaseStorage()
</script>
```

Appelez ces composables dans le setup. Avec Nuxt, utilisez les [imports automatiques du module](/fr/nuxt/configuration.md#Auto-imports) pour accéder à l’application courante. Si vous avez plusieurs applications Firebase, passez l’application Firebase voulue à la fonction du SDK concernée, par exemple `getFirestore(app)`.

## Autres services Firebase %{#Other-Firebase-Services}%

Pour tout autre service que VueFire ne couvre pas, utilisez directement le SDK Firebase en passant l’application Firebase comme premier paramètre :

```vue
<script setup>
import { useFirebaseApp } from 'vuefire'
import { getMessaging } from 'firebase/messaging'

const firebaseApp = useFirebaseApp()
const messaging = getMessaging(firebaseApp)
</script>
```

Si vous le faites très souvent, vous pouvez créer un composable dédié :

::: code-group Fichiers

```ts [composables/firebase-messaging.ts]
import { getMessaging } from 'firebase/messaging'
import { useFirebaseApp } from 'vuefire'

export function useFirebaseMessaging() {
  return getMessaging(useFirebaseApp())
}
```

```vue [MyComponent.vue]
<script setup>
import { useFirebaseMessaging } from '~/composables/firebase-messaging'

const messaging = useFirebaseMessaging()
</script>
```

:::

Utilisez les services réservés au navigateur, comme Messaging et Analytics, dans des environnements de navigateur compatibles. Par exemple, initialisez Analytics dans votre point d’entrée client après avoir vérifié la compatibilité du navigateur.

```ts
import { getAnalytics, isSupported } from 'firebase/analytics'
import { firebaseApp } from './firebase'

isSupported().then((supported) => {
  if (supported) getAnalytics(firebaseApp)
})
```

## Nuxt %{#Nuxt}%

Pour les services réservés au navigateur comme Analytics, utilisez un plugin client après avoir [configuré Nuxt VueFire](/fr/nuxt/getting-started.md). Placez ce fichier dans `app/plugins/analytics.client.ts` (`plugins/analytics.client.ts` avec Nuxt 3). Le suffixe `.client` exclut le plugin du rendu côté serveur.

```ts
import { getAnalytics, isSupported } from 'firebase/analytics'

export default defineNuxtPlugin(async () => {
  const app = useFirebaseApp()
  const analytics = (await isSupported()) ? getAnalytics(app) : null
  return { provide: { analytics } }
})
```

Lisez `useNuxtApp().$analytics` dans le code client. Vérifiez qu’il est disponible avant d’enregistrer des événements. Consultez [les plugins Nuxt](https://nuxt.com/docs/4.x/guide/directory-structure/app/plugins) pour l’enregistrement et l’ordre d’exécution.
