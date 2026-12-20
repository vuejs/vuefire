---
description: Renderiza datos de Firebase en el servidor con Vue, espera a las vinculaciones pendientes e hidrata el cliente con el estado inicial.
---

# Renderizado en el servidor (SSR) %{#Server-Side-Rendering-SSR-}%

::: tip Consejo
¿Usas Nuxt? La [guía de SSR de Nuxt](/es/nuxt/ssr.md) explica la hidratación automática, las claves de las consultas y las páginas para usuarios autenticados. La integración manual que se describe a continuación es para otras configuraciones de Vue.
:::

## Aislamiento de solicitudes en VueFire 3.3 %{#Request-isolation-in-VueFire-3-3}%

Crea una app de Vue por cada solicitud. Una app de Firebase se puede compartir, pero cada app de Vue tiene sus propias lecturas pendientes, su estado inicial y su usuario actual. Instala VueFire antes de registrar vinculaciones. No guardes datos de la solicitud en refs a nivel de módulo.

En las integraciones manuales, llama a `useSSRInitialState(undefined, firebaseApp, app)` antes de renderizar. Serializa el estado ya rellenado con el serializador seguro de tu framework. En el cliente, pasa el estado restaurado a `useSSRInitialState(state, firebaseApp, app)` antes de montar la app. En las vinculaciones de componentes, VueFire registra el hook de prefetch. Para el resto de vinculaciones, [espera a las lecturas pendientes](#Usage-outside-of-components).

## SSR con Vitesse %{#SSR-with-Vitesse}%

Vue espera a las vinculaciones de los componentes durante el renderizado en el servidor. Ambos ejemplos leen un documento de cuestionario y dejan que VueFire registre el hook de prefetch.

<FirebaseExample>

```vue
<script setup>
import { ref as dbRef } from 'firebase/database'
import { useDatabaseObject, useDatabase } from 'vuefire'

const db = useDatabase()
const quizId = 'first'
const quizResults = useDatabaseObject(dbRef(db, 'quizzes/' + quizId))
</script>
```

```vue
<script setup>
import { doc } from 'firebase/firestore'
import { useDocument, useFirestore } from 'vuefire'

const db = useFirestore()
const quizId = 'first'
const quizResults = useDocument(doc(db, 'quizzes', quizId))
</script>
```

</FirebaseExample>

Solo tienes que escapar y serializar los datos hacia el cliente y gestionar la hidratación del estado. Esto depende de lo que uses para hacer SSR, pero debería parecerse a este ejemplo, que usa [la plantilla Vitesse](https://github.com/antfu/vitesse):

Añade un archivo `src/modules/vuefire.ts` (o `.js`):

```ts
// src/modules/vuefire.ts
import { initializeApp } from 'firebase/app'
import { VueFire, useSSRInitialState } from 'vuefire'
import type { UserModule } from '~/types'

export const install: UserModule = ({ isClient, initialState, app }) => {
  const firebaseApp = initializeApp({
    // tu configuración
  })

  app.use(VueFire, { firebaseApp })

  if (isClient) {
    // reutiliza el estado inicial en el cliente
    useSSRInitialState(initialState.vuefire, firebaseApp, app)
  } else {
    // en el servidor nos aseguramos de que todos los datos se recojan en este objeto
    initialState.vuefire = useSSRInitialState(
      // deja que `useSSRInitialState` cree el objeto inicial por nosotros
      undefined,
      firebaseApp,
      app,
    )
  }
}
```

VueFire usa la app de Vue actual en el setup de los componentes y dentro de `app.runWithContext()`. Fuera de esos contextos, pasa la app de Vue de la solicitud a `useSSRInitialState(state, firebaseApp, app)` y a `await usePendingPromises(firebaseApp, app)`. Las llamadas existentes que solo reciben la app de Firebase siguen funcionando tras una única instalación de VueFire en entornos de ejecución con `WeakRef`. En el servidor, en cuanto varias apps de Vue comparten esa app de Firebase, VueFire exige una app explícita o un contexto de Vue para no mezclar solicitudes. En el navegador, estas llamadas usan la app instalada más recientemente.

Ten en cuenta que, de forma predeterminada, vite-ssg (que usa Vitesse) serializa el estado con `JSON.stringify()`, que es más rápido pero no admite tipos de valor de Firestore como `Timestamp`, `GeoPoint`, `Bytes`, `VectorValue` y los valores BSON de Firebase 13, y además expone tu aplicación a algunos ataques **si tus datos proceden del usuario**. Puedes usar una función `transformState` personalizada para resolverlo:

```ts{6-9,18-22}
// src/main.ts
// https://github.com/Rich-Harris/devalue#usage
import * as devalue from 'devalue'
import { ViteSSG } from 'vite-ssg'
import App from './App.vue'
import {
  devalueCustomParsers,
  devalueCustomStringifiers,
} from 'vuefire'

export const createApp = ViteSSG(
  App,
  { routes },
  ({ app, router, initialState }) => {
    // ...
  },
  {
    transformState(state) {
      return import.meta.env.SSR
        ? devalue.stringify(state, devalueCustomStringifiers)
        : devalue.parse(state, devalueCustomParsers)
    },
  }
)
```

::: tip Consejo
En los proyectos de Nuxt, el [plugin `nuxt-vuefire`](../nuxt/ssr.md) se encarga de esto sin configuración adicional.
:::

La seguridad web es un tema amplio que no podemos cubrir aquí. Te recomendamos leer estos recursos para profundizar:

- [Serialización del estado en vite-ssg](https://github.com/antfu/vite-ssg#state-serialization)
- [Buenas prácticas de SSR para Vue.js](https://vuejs.org/guide/best-practices/security.html#server-side-rendering-ssr)

## Paquetes de cliente de Firestore más pequeños %{#Smaller-Firestore-client-bundles}%

<!-- stable -->
Con VueFire 3.3, conserva la serialización anterior.
<!-- end -->

<!-- next -->
**A partir de VueFire 3.4 (aún sin publicar)**, si usas las funciones de `devalue`, añade `VueFireVite()` a los plugins de `vite.config.ts`. Vite elimina las exportaciones de Firestore que el cliente no usa en producción. Si no se pueden determinar las exportaciones del SDK, VueFire mantiene la búsqueda habitual.

```ts
import { defineConfig } from 'vite'
import { VueFireVite } from 'vuefire/vite'

export default defineConfig({
  plugins: [VueFireVite()],
})
```

Con `nuxt-vuefire` 1.3 (aún sin publicar) y VueFire 3.4, Nuxt añade el plugin automáticamente si la carga útil de Firestore está activada.
<!-- end -->

## Claves de SSR manuales %{#Manual-SSR-keys}%

Siempre que es posible, VueFire infiere automáticamente una clave de SSR a partir de la ruta del documento o de la colección. Esto significa que hay algunos casos en los que **tienes que proporcionar un `ssrKey` manual**:

- Al usar consultas. Una consulta de Firestore no tiene ruta, y una consulta de Realtime Database comparte su ruta con todas las demás consultas sobre los mismos datos.
- Al vincular el mismo documento varias veces

En estos casos, pasa el `ssrKey` como segundo argumento a `useDocument()`, `useCollection()`, etc.:

<FirebaseExample>

```ts
useDatabaseList(queryRef, { ssrKey: 'my-quiz' })
```

```ts
useCollection(queryRef, { ssrKey: 'my-quiz' })
```

</FirebaseExample>

En una misma petición SSR, asigna un `ssrKey` distinto a cada fuente de datos de un mismo servicio de Firebase. Por ejemplo, usa `open-quizzes` y `closed-quizzes` para dos consultas filtradas. Usa las mismas claves en el cliente. Si las dos consultas comparten una clave, ambos enlaces pueden recibir el mismo resultado durante la hidratación. Un error de permisos también puede borrar el valor compartido.

<!-- next -->
**A partir de VueFire 3.4 (aún sin publicar)**, VueFire avisa en desarrollo si detecta que distintas fuentes de Firestore o de Realtime Database comparten una clave entre las lecturas de SSR pendientes.
<!-- end -->

## Uso fuera de los componentes %{#Usage-outside-of-components}%

Si un store de [Pinia](https://pinia.vuejs.org) gestiona la vinculación, expón una función que devuelva su promesa actual. Cada componente que muestra el cuestionario podrá esperar la misma lectura. `usePendingPromises()` vacía la lista de lecturas pendientes de la solicitud, por lo que el segundo componente podría renderizarse demasiado pronto.

```js
// stores/quiz.js
import { defineStore } from 'pinia'
import { doc } from 'firebase/firestore'
import { useDocument, useFirestore } from 'vuefire'

export const useQuizStore = defineStore('quiz', () => {
  const { data: quiz, promise } = useDocument(doc(useFirestore(), 'quizzes', 'first'))
  return { quiz, waitForQuiz: () => promise.value }
})
```

```vue
<script setup>
import { onServerPrefetch } from 'vue'
import { useQuizStore } from '~/stores/quiz'

const quizStore = useQuizStore()
onServerPrefetch(() => quizStore.waitForQuiz())
</script>
```

Aunque el enfoque recomendado es usar `onServerPrefetch()`, otra posibilidad es [usar `<Suspense>`](https://vuejs.org/guide/built-ins/suspense.html#suspense) para poder usar `await` dentro de `setup()`:

```vue
<script setup>
import { useQuizStore } from '~/stores/quiz'

const quizStore = useQuizStore()
await quizStore.waitForQuiz()
</script>
```
