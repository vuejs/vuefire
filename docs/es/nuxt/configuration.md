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

### Firestore en el payload de Nuxt %{#Firestore-payloads}%

<!-- stable -->
Con `nuxt-vuefire` 1.2, conserva la configuración anterior. El módulo siempre incluye los controladores de valores de Firestore en el payload.
<!-- end -->

<!-- next -->
**A partir de `nuxt-vuefire` 1.3 (aún sin publicar)**, si tu aplicación solo usa Auth, añade `firestorePayload: false` en `vuefire` para evitar que estos controladores incluyan Firestore en el paquete del cliente.

Mantén el valor predeterminado (`true`) si el payload de Nuxt puede contener valores de Firestore como `Timestamp`, `GeoPoint` o `Bytes`, aunque solo se creen en el servidor. Los identificadores de documentos no enumerables se conservan en ambos casos. Otras importaciones pueden seguir incluyendo Firestore en el paquete.
<!-- end -->

## Importaciones automáticas %{#Auto-imports}%

En una app de Nuxt con las importaciones automáticas activadas, usa estas funciones directamente dentro del setup de los componentes. Importa las funciones del SDK de Firebase, como `collection`, `doc` y `signOut`, desde sus paquetes de Firebase.

| Servicio | Funciones disponibles |
| --- | --- |
| App de Firebase | `useFirebaseApp()` |
| Firestore | `useFirestore()`, `useCollection()`, `useDocument()` |
| Realtime Database | `useDatabase()`, `useDatabaseList()`, `useDatabaseObject()` |
| Cloud Storage | `useFirebaseStorage()`, `useStorageFile()`, `useStorageFileUrl()`, `useStorageFileMetadata()` |
| Authentication, si está activada | `useFirebaseAuth()`, `useCurrentUser()`, `getCurrentUser()` |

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
