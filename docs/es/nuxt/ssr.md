---
description: Carga datos de Firebase durante el renderizado en el servidor de Nuxt, asigna claves a las consultas e hidrata las vinculaciones de usuarios autenticados.
---

# Renderizado en el servidor en Nuxt %{#Server-side-rendering-in-Nuxt}%

Usa el renderizado en el servidor (SSR) cuando la primera respuesta HTML deba incluir datos de Firebase. Nuxt VueFire registra el plugin de VueFire para cada app de Vue y transfiere los datos iniciales al navegador. Puedes usar el mismo componente para el renderizado en el servidor y para las actualizaciones en vivo.

## Qué se ejecuta dónde %{#What-runs-where}%

1. Durante el setup, `useDocument()` o `useCollection()` registran una lectura inicial. Vue espera a los hooks de prefetch de los componentes antes de renderizar.
2. Nuxt VueFire guarda el estado inicial en el payload de la solicitud actual. El estado y las lecturas pendientes pertenecen a esa app de Vue, aunque las solicitudes compartan una app de Firebase.
3. El navegador hidrata el componente a partir del payload y escucha las actualizaciones. Cuando sales de la página, VueFire detiene los listeners del componente.

Con Nuxt VueFire 1.3 y VueFire 3.4 en servidores con `AsyncLocalStorage` nativo, `useFirestore()` conserva la app de Firebase de la solicitud después de `await` en el middleware y los plugins de Nuxt. La función `useFirebaseApp()` importada automáticamente necesita el contexto de Nuxt, que puede perderse después de `await`. Si llamas directamente al SDK de Firebase, guarda la app con `const app = useFirebaseApp()` antes del primer `await` y pásala a `getFirestore(app)`. La app predeterminada puede corresponder a una sesión de invitado.

Mantén activados los payloads JSON enriquecidos de Nuxt. VueFire los usa para restaurar los tipos de Firestore en el navegador. Si un `Timestamp` pierde su método `toDate()` o `toMillis()` después de recargar la página, comprueba tu [versión de Nuxt](./getting-started.md#Installation) y elimina cualquier ajuste `experimental.renderJsonPayloads: false`.

No necesitas llamar a `useSSRInitialState()` ni a `usePendingPromises()` para estas vinculaciones de componentes. Mantén los refs específicos de cada usuario dentro del setup o de un composable llamado desde el setup. Un ref a nivel de módulo puede sobrevivir a la solicitud.

## Elegir una clave de SSR %{#Choose-an-SSR-key}%

VueFire puede inferir una clave a partir de la ruta de un documento. Varias consultas con filtros distintos pueden compartir esa ruta. Asigna a cada vinculación un `ssrKey` estable y único cuando uses consultas o vincules dos veces la misma fuente. Usa las mismas claves en el servidor y en el navegador.

```vue
<script setup>
import { collection, query, where } from 'firebase/firestore'

const todos = collection(useFirestore(), 'todos')
const open = useCollection(query(todos, where('done', '==', false)), {
  ssrKey: 'todos-open',
})
const completed = useCollection(query(todos, where('done', '==', true)), {
  ssrKey: 'todos-completed',
})
</script>

<template>
  <p>{{ open.length }} open, {{ completed.length }} completed</p>
</template>
```

Pruébalo con los [datos de las tareas](./realtime-data.md#Filter-a-Firestore-collection). Abre el código fuente de la página para comprobar los recuentos iniciales. Después, cambia el campo `done` de un documento y observa cómo se actualizan los recuentos en el navegador.

## Datos solo del navegador %{#Browser-only-data}%

Si el servidor no puede leer los datos de un usuario, mueve la vinculación a un componente hijo y renderiza ese hijo dentro de [`<ClientOnly>`](https://nuxt.com/docs/4.x/api/components/client-only). Si solo pones la plantilla dentro de `<ClientOnly>`, el setup del componente padre se sigue ejecutando en el servidor.

```vue
<template>
  <ClientOnly>
    <PrivateTodos />
    <template #fallback>Loading your todos…</template>
  </ClientOnly>
</template>
```

Para una app que solo se ejecuta en el cliente, establece `ssr: false` en el nivel superior de `nuxt.config.ts`. Consulta las [opciones de despliegue](./deployment.md) para rutas estáticas e híbridas.

## Páginas para usuarios autenticados %{#Signed-in-pages}%

La persistencia del navegador por sí sola no puede identificar al visitante en la solicitud HTTP inicial. Para renderizar una página privada en el servidor, configura las [cookies de sesión](./auth.md#Session-Cookie) y el Admin SDK. Una sesión verificada permite al servidor iniciar sesión como el usuario. Las Firebase Security Rules del usuario se siguen aplicando al SDK web.

Nuxt VueFire envía `Cache-Control: private, no-store` en las páginas renderizadas para un usuario que ha iniciado sesión. Evita prerrenderizar o compartir respuestas en caché en las rutas personalizadas. Todo lo que renderices o serialices en el payload está disponible para el navegador.

Si faltan datos tras recargar, compara la [respuesta de la sesión](./auth.md#Check-the-session-endpoint), los permisos de lectura y las claves de SSR. Consulta la [guía principal de SSR](/es/guide/ssr.md) para las vinculaciones fuera del setup de los componentes.
