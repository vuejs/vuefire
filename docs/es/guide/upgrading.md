---
description: Actualiza de VueFire 3.3 a 3.4 y revisa el estado de las solicitudes, las apps de Firebase con nombre y los errores de permisos en tus vinculaciones.
---

# Actualizar a VueFire 3.4 %{#Upgrade-to-VueFire-3-3}%

Instala VueFire 3.4 en tu aplicación de Vue. Si ya usas una versión compatible del SDK de Firebase, puedes conservarla.

```sh
npm install vuefire@3.4.0
```

En Nuxt, [actualiza ambos paquetes a la vez](/es/nuxt/upgrading.md). ¿Vienes de VueFire 2? Empieza por la [guía de migración](/es/cookbook/migration-v2-v3.md).

- Si usas la [Options API](./getting-started.md#Options-API) con Vue 2.7 o 3.2, actualiza a VueFire 3.4 para vincular datos.
- Si Firestore deniega el acceso, al [volver a vincular el mismo documento o consulta](./realtime-data.md#Subscription-state) en la misma instancia de Firestore, VueFire espera en el cliente la confirmación del servidor. Prueba los estados de carga y error sin conexión.
- En VueFire 3.4, las listas de Realtime Database vinculadas mediante la Options API se restablecen a `[]` en lugar de `null` cuando se deniega el acceso.
- Si usas Vite y serializas datos de Firestore con `devalue`, puedes añadir [`VueFireVite()`](./ssr.md#Smaller-Firestore-client-bundles) para eliminar las exportaciones de Firestore que no se usan en la compilación del cliente para producción.
- Para eliminar un archivo subido, llama a [`deleteObject()`](./storage.md#Deleting-a-file) en su vinculación.

Si actualizas desde VueFire 3.2, revisa también los cambios siguientes.

## Revisar el renderizado en el servidor %{#Check-server-rendering}%

El setup de los componentes y `app.runWithContext()` ya proporcionan una app de Vue. Fuera de ese contexto, pasa de forma explícita la app de Vue de la solicitud actual. Esto importa cuando más de una app de Vue comparte una app de Firebase.

```ts
import { usePendingPromises, useSSRInitialState } from 'vuefire'

// Antes de renderizar la solicitud
const state = useSSRInitialState(undefined, firebaseApp, app)

// Después de registrar cualquier vinculación fuera de los componentes
await usePendingPromises(firebaseApp, app)
```

Para los helpers de Auth del lado del servidor fuera de un contexto de Vue, usa `useCurrentUser(undefined, app)` o `await getCurrentUser(undefined, app)`. Consulta [el aislamiento de solicitudes](./ssr.md#Request-isolation-in-VueFire-3-3).

En Vue 2.7 con SSR o con apps de Firebase con nombre, llama a `VueFire(app, { firebaseApp })` en cada app raíz. Consulta la [configuración para Vue 2](./getting-started.md#Vue-2).

## Revisar los cambios en tus componentes %{#Check-changes-in-your-components}%

- **Acceso de lectura**: cuando se deniega el acceso, las colecciones de Firestore y `useDatabaseList()` pasan a `[]`. Los documentos, los objetos, las URL de Storage y los metadatos pasan a ser `null`. [Gestiona los fallos de lectura](/es/cookbook/loading-state.md) antes de mostrar un estado vacío.
- **Apps de Firebase con nombre**: pasar un nombre a `useFirebaseApp`, `useFirestore`, `useDatabase` o `useFirebaseStorage` selecciona exactamente esa app, también en los componentes. Si el nombre no existe, se lanza un error. Omite el argumento para usar la app instalada.
- **Converters de Firestore**: VueFire conserva las instancias de clase anidadas y no recorre las referencias que contienen. Devuelve objetos simples en los campos que contengan referencias que quieras que VueFire siga.
- **App Check**: las builds de producción ignoran la opción de depuración. Verifica el proveedor desplegado antes de aplicar App Check.

## Revisar las credenciales del servidor %{#Check-server-credentials}%

Estos cambios afectan a `vuefire/server`, que se ejecuta en tu servidor.

- **Revocación de sesiones**: `decodeSessionCookie()` comprueba la revocación de forma predeterminada. Esto requiere permiso para leer los usuarios de Firebase Auth y añade una solicitud por cada sesión válida. Pasa `false` como tercer argumento para omitir la comprobación; en ese caso, las sesiones revocadas siguen siendo válidas hasta que caducan.
- **Orden de las credenciales** — `ensureAdminApp()` comprueba primero `GOOGLE_APPLICATION_CREDENTIALS`, incluso si contiene una ruta de archivo. Solo si no está definida, `FIREBASE_PRIVATE_KEY` tiene prioridad sobre la cuenta de la plataforma Firebase. Elimina ambas variables para usar las credenciales de la plataforma.
- **Mensajes de error**: los errores que se lanzan al inicializar el Admin SDK o al crear un token de App Check ya no incluyen el mensaje ni el código originales del SDK. Revisa los logs y la configuración de tu servidor en lugar de comparar esos mensajes.

Consulta las [notas de la versión 3.4.0](https://github.com/vuejs/vuefire/blob/v3.4.0/CHANGELOG.md) para ver todos los cambios.
