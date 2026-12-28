---
description: Configura el módulo de Nuxt VueFire en nuxt.config.ts y elige qué funciones de Firebase activar en tu app.
---

# Configuración del módulo %{#Module-configuration}%

Registra `nuxt-vuefire` una sola vez en `nuxt.config.ts`. Coloca los ajustes de la app web de Firebase en `vuefire.config` y, junto a ellos, las funciones que quieras. Si estás empezando un proyecto, [instala primero los paquetes](./getting-started.md#Installation).

```ts
export default defineNuxtConfig({
  modules: ['nuxt-vuefire'],
  vuefire: {
    config: {
      apiKey: '...',
      authDomain: '...',
      projectId: '...',
      appId: '...',
      databaseURL: '...',
      storageBucket: '...',
    },
    auth: true,
  },
})
```

Copia los valores de tu app web de Firebase. Omite `databaseURL` y `storageBucket` si no usas esos servicios. El módulo pone `config` a disposición del navegador. Mantén las credenciales de la cuenta de servicio en el servidor.

## Elegir las funciones que necesitas %{#Choose-the-features-you-need}%

| Opción | Cuándo usarla |
| --- | --- |
| `config` | Obligatoria. El módulo pasa este objeto a `initializeApp()`. |
| `auth` | Activa la [autenticación](./auth.md) con `true` (`false` por defecto). El SSR autenticado requiere credenciales de Admin o emuladores. |
| `auth.sessionCookie` | Activa el [SSR para usuarios autenticados](./auth.md#Session-Cookie) con un objeto de opciones de Auth. Desactivada de forma predeterminada. |
| `appCheck` | Define un [proveedor y una clave de sitio](./app-check.md) para inicializar App Check. |
| `emulators` | [Detecta los emuladores en ejecución](./emulators.md) durante el desarrollo. Establécela en `false` para desactivarla. |
| `useRole` | Activa los plugins del servidor con una [cuenta de servicio del entorno de ejecución](./environment-variables.md#Admin-SDK). Su valor predeterminado es `false`. |
| `admin.options` | Pasa al Admin SDK opciones de inicialización exclusivas del servidor, como `projectId`. Configura las credenciales por separado. |

Consulta los [tipos de las opciones del módulo](/api/nuxt-vuefire/interfaces/VueFireNuxtModuleOptions.md) para ver las firmas completas. Reinicia Nuxt después de cambiar las opciones del módulo.

### Elegir una base de datos de Firestore %{#Choose-a-Firestore-database}%

En Nuxt VueFire 1.3, `useFirestore()` devuelve la base de datos `(default)`. Para usar una base de datos con nombre, instala `firebase@9.23.0` o posterior, importa `getFirestore` de `firebase/firestore` y llama a `getFirestore(useFirebaseApp(), 'archive')`. Si usas el emulador, conecta esa instancia antes de leer o escribir.

<!-- next -->
En `main` (aún sin publicar, previsto para Nuxt VueFire 1.4 y VueFire 3.5), configura `vuefire.firestore.databaseId` en `nuxt.config.ts` para usar `archive` en el servidor y en el navegador.

```ts
export default defineNuxtConfig({
  modules: ['nuxt-vuefire'],
  vuefire: {
    config: { apiKey: '...', projectId: '...', appId: '...' },
    firestore: { databaseId: 'archive' },
  },
})
```

En el setup de un componente, `useFirestore()` ahora devuelve `archive`, tanto si Nuxt lo importa automáticamente como si lo importas desde `vuefire`. Pasa `databaseId` para elegir otra base de datos en una sola llamada.

```ts
const archive = useFirestore()
const reports = useFirestore({ databaseId: 'reports' })
const primary = useFirestore({ databaseId: '(default)' })
```

La opción solo se aplica a la aplicación de Firebase que inicializa Nuxt VueFire. `useFirestore('shop')` sigue seleccionando la aplicación `shop`. Las llamadas directas al SDK de Firebase conservan sus valores predeterminados.

En el hook `app:rendered` del servidor, `state.f` incluye las claves de `archive` y `(default)`. Si una clave existe en ambas bases, al leerla obtienes el valor de `archive`. `delete state.f.profile` elimina la clave de ambas cachés.

Si ambas cachés contienen `profile`, `delete state.f.profile.secret` solo modifica el objeto de `archive`. Elimina los campos anidados en cada caché afectada de `state.databases`. La vista del servidor `state.f` no admite `Object.defineProperty` ni `Object.freeze`.

Al ejecutar `delete state.f` en el estado registrado, eliminas de `payload.vuefire` todas las cachés de Firestore de VueFire, incluida la de `reports`. Filtra por separado las copias que tu aplicación guarde en otros lugares, por ejemplo en `useState`. Eliminar `f` en una copia simple no tiene ese efecto. Si sustituyes el estado, regístralo primero con `nuxtApp.payload.vuefire = useSSRInitialState(replacement, firebaseApp, nuxtApp.vueApp)` y luego elimina `nuxtApp.payload.vuefire.f`.

Para filtrar una sola base, edita su caché en `state.databases`. Este plugin del servidor elimina una clave de todas las cachés.

```js
export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.hook('app:rendered', () => {
    const state = nuxtApp.payload.vuefire
    const caches = state.databases ? Object.values(state.databases) : [state.f]
    for (const cache of caches) delete cache.profile
  })
})
```

Si configuras `databaseId` y activas el [emulador de Firestore](./emulators.md), Nuxt conecta `(default)` al inicio. Cada base de datos con nombre, incluida `archive`, se conecta la primera vez que la seleccionas con `useFirestore()`. Si usas primero `getFirestore(app, 'archive')`, llama a `connectFirestoreEmulator()` en esa instancia antes de leer o escribir. Conecta las demás aplicaciones de Firebase manualmente.
<!-- end -->

### Firestore en el payload de Nuxt %{#Firestore-payloads}%

**A partir de `nuxt-vuefire` 1.3**, si tu aplicación solo usa Auth, añade `firestorePayload: false` en `vuefire` para evitar que los controladores de la carga útil de Firestore incluyan Firestore en el paquete del cliente.

Mantén el valor predeterminado (`true`) si el payload de Nuxt puede contener valores de Firestore como `Timestamp`, `GeoPoint` o `Bytes`, aunque solo se creen en el servidor. Los identificadores de documentos no enumerables se conservan en ambos casos. Otras importaciones pueden seguir incluyendo Firestore en el paquete.

## Importaciones automáticas %{#Auto-imports}%

En una app de Nuxt con las importaciones automáticas activadas, usa estas funciones directamente dentro del setup de los componentes. Importa las funciones del SDK de Firebase, como `collection`, `doc` y `signOut`, desde sus paquetes de Firebase.

| Servicio | Funciones disponibles |
| --- | --- |
| App de Firebase | `useFirebaseApp()` |
| Firestore | `useFirestore()`, `useCollection()`, `useDocument()`, `useCollectionMap()` (aún sin publicar, previsto para Nuxt VueFire 1.4 y VueFire 3.5) |
| Realtime Database | `useDatabase()`, `useDatabaseList()`, `useDatabaseObject()` |
| Cloud Storage | `useFirebaseStorage()`, `useStorageFile()`, `useStorageFileUrl()`, `useStorageFileMetadata()` |
| Authentication, si está activada | `useFirebaseAuth()`, `useCurrentUser()`, `getCurrentUser()` |

<!-- next -->

En `main` (aún sin publicar, previsto para VueFire 3.5), también está disponible `useStorageList()`.

<!-- end -->

Para importaciones explícitas, usa `#imports` para los wrappers de Nuxt. Los helpers de usuario usan la app de Nuxt actual para encontrar la solicitud correcta durante el SSR.

```vue
<script setup>
import { useFirebaseApp } from '#imports'

const projectId = useFirebaseApp().options.projectId
</script>

<template>
  <p>Connected to {{ projectId }}</p>
</template>
```

## Añadir otro servicio de Firebase %{#Add-another-Firebase-service}%

Usa la app inicializada que devuelve `useFirebaseApp()`. Para los SDK exclusivos del navegador, crea un [plugin de cliente para Analytics](/es/guide/other-firebase-services.md#Nuxt). No necesitas una segunda llamada a `initializeApp()` ni a `app.use(VueFire)`.
