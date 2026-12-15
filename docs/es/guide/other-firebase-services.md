---
description: Accede a los servicios de Firebase con los composables de VueFire e inicializa servicios exclusivos del navegador, como Analytics, en Vue y Nuxt.
---

# Servicios de Firebase %{#Firebase-Services}%

Llama al composable de un servicio en el setup del componente para acceder a la instancia de Firebase configurada por el plugin de VueFire. Para Auth, primero [activa el módulo de Auth](./auth.md).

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

Llama a estos composables en setup. En Nuxt, usa las [importaciones automáticas del módulo](/es/nuxt/configuration.md#Auto-imports) para acceder a la app actual. Si tienes varias apps de Firebase, pasa la app de Firebase que quieras a la función correspondiente del SDK, como `getFirestore(app)`.

## Otros servicios de Firebase %{#Other-Firebase-Services}%

Para cualquier otro servicio que VueFire no cubra, debes usar directamente el SDK de Firebase y pasar la app de Firebase como primer parámetro:

```vue
<script setup>
import { useFirebaseApp } from 'vuefire'
import { getMessaging } from 'firebase/messaging'

const firebaseApp = useFirebaseApp()
const messaging = getMessaging(firebaseApp)
</script>
```

Si lo usas muy a menudo, puedes crear un composable para ello:

::: code-group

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

Usa los servicios exclusivos del navegador, como Messaging y Analytics, en entornos de navegador compatibles. Por ejemplo, inicializa Analytics en el punto de entrada del cliente después de comprobar la compatibilidad del navegador.

```ts
import { getAnalytics, isSupported } from 'firebase/analytics'
import { firebaseApp } from './firebase'

isSupported().then((supported) => {
  if (supported) getAnalytics(firebaseApp)
})
```

## Nuxt %{#Nuxt}%

Para servicios exclusivos del navegador como Analytics, usa un plugin de cliente después de [configurar VueFire para Nuxt](/es/nuxt/getting-started.md). Coloca este archivo en `app/plugins/analytics.client.ts` (`plugins/analytics.client.ts` en Nuxt 3). El sufijo `.client` deja el plugin fuera del renderizado en el servidor.

```ts
import { getAnalytics, isSupported } from 'firebase/analytics'

export default defineNuxtPlugin(async () => {
  const app = useFirebaseApp()
  const analytics = (await isSupported()) ? getAnalytics(app) : null
  return { provide: { analytics } }
})
```

Lee `useNuxtApp().$analytics` en el código del cliente. Comprueba que esté disponible antes de registrar eventos. Consulta [los plugins de Nuxt](https://nuxt.com/docs/4.x/guide/directory-structure/app/plugins) para saber cómo se registran y en qué orden se ejecutan.
