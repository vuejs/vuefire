---
description: Instala nuxt-vuefire, configura Firebase y renderiza una lista de tareas en vivo con Firestore o Realtime Database en una página de Nuxt.
---

# Primeros pasos con Nuxt %{#Getting-Started-with-Nuxt}%

El módulo de Nuxt inicializa Firebase, registra VueFire e importa automáticamente los composables de VueFire. Si usas Vue sin Nuxt, sigue la [guía de configuración de Vue](/es/guide/getting-started.md).

¿Es tu primera vez con Firebase? [Prueba los emuladores](./emulators.md) con un proyecto de demostración. ¿Vas a actualizar una app existente? Sigue la [lista de comprobación para actualizar a 1.2](./upgrading.md).

## Instalación %{#Installation}%

Nuxt VueFire requiere **Nuxt 3.6.2 o posterior** (incluido Nuxt 4) y **Node.js 22 o posterior**. Comprueba también los requisitos de Node.js de tu versión de Nuxt.

Comprueba tu versión de Nuxt directamente. `nuxt-vuefire@1.2.0` declaraba Nuxt 3.1.0 como mínimo. La comprobación de **Nuxt 3.6.2** se aplica al módulo de la rama `main` y a las versiones que incluyen este cambio.

Si la versión de Nuxt es inferior al mínimo declarado por el módulo instalado, Nuxt desactiva VueFire y muestra «Module `vuefire` is disabled». Una importación explícita como `import { useCurrentUser } from '#imports'` puede hacer que falle la compilación.

Instala el módulo junto con VueFire y el SDK de Firebase para JS en tu proyecto de Nuxt.

::: code-group

```sh [pnpm]
pnpm add firebase vuefire nuxt-vuefire
```

```sh [yarn]
yarn add firebase vuefire nuxt-vuefire
```

```sh [npm]
npm install firebase vuefire nuxt-vuefire
```

:::

Para el [renderizado en el servidor](./ssr.md) (activado de forma predeterminada), instala también el Admin SDK y sus dependencias peer. Omite este paso si estableces `ssr: false`.

::: code-group

```sh [pnpm]
pnpm install firebase-admin firebase-functions @firebase/app-types
```

```sh [yarn]
yarn add firebase-admin firebase-functions @firebase/app-types
```

```sh [npm]
npm install firebase-admin firebase-functions @firebase/app-types
```

:::

Nuxt VueFire 1.2 requiere VueFire 3.3 o posterior. Es compatible con `firebase` `^9.0.0 || ^10.0.0 || ^11.1.0 || ^12.0.0 || ^13.0.0` y `firebase-admin` `^11.3.0 || ^12.2.0 || ^13.0.1 || ^14.0.0`.

## Configuración %{#Configuration}%

[Registra una app web en Firebase](https://firebase.google.com/docs/web/setup#register-app). Añade `nuxt-vuefire` a `modules` en `nuxt.config.ts` y sustituye los valores de ejemplo de `vuefire.config` por la configuración de tu app web. Mantén las credenciales del Admin SDK fuera de esta configuración pública.

```ts
export default defineNuxtConfig({
  modules: ['nuxt-vuefire'],
  vuefire: {
    config: {
      apiKey: '...',
      authDomain: '...',
      projectId: '...',
      appId: '...',
    },
  },
})
```

### Escuchar una colección de Firestore %{#Listen-to-a-Firestore-collection}%

[Crea una base de datos de Firestore](https://firebase.google.com/docs/firestore/quickstart) y añade un documento a la colección `todos`. Asigna a su campo `text` el string `Buy milk`. Asegúrate de que tu app tenga permiso para leer la colección.

En una app de Nuxt nueva, sustituye la pantalla de bienvenida de `app/app.vue` (`app.vue` en Nuxt 3) por este componente.

<!--@include: ../../../README.md#firestore-todos-->

Ejecuta `npm run dev` y abre la app. Cambia **Buy milk** por **Buy oat milk** en la consola de Firebase. La lista debería actualizarse sin recargar la página.

### Usar Realtime Database en su lugar %{#Use-Realtime-Database-instead}%

Añade `databaseURL` a `vuefire.config` y sigue el [ejemplo de Realtime Database](./realtime-data.md#Read-a-Realtime-Database-list). Puedes usar ambas bases de datos en la misma app.

## Funciones del servidor %{#Server-features}%

### Configurar el Admin SDK %{#Configuring-the-Admin-SDK}%

Para identificar al usuario durante el SSR, configura las credenciales del Admin SDK o inicia los [emuladores](./emulators.md). En `main`, sin ellos, el servidor renderiza de forma anónima y el inicio de sesión funciona en el navegador. Con `nuxt-vuefire@1.2.0` necesitas credenciales o emuladores siempre que actives tanto SSR como `auth`.

En Firebase App Hosting,
establece `vuefire.useRole` en `true` para activar los plugins del servidor con la cuenta de servicio
del entorno de ejecución. No definas `GOOGLE_APPLICATION_CREDENTIALS` para usar las credenciales
predeterminadas de la aplicación. Esta opción no concede permisos a la cuenta.

```ts
export default defineNuxtConfig({
  vuefire: {
    useRole: true,
    auth: { enabled: true, sessionCookie: true },
    // Mantén aquí tu configuración de Firebase.
  },
})
```

Para el desarrollo local, [ejecuta los emuladores](./emulators.md) o [proporciona credenciales del servidor](./environment-variables.md#Admin-SDK). Mantén las credenciales fuera de la configuración pública de la app web.

### Configuración adicional %{#Additional-configuration}%

Activa [Auth](./auth.md) para seguir el inicio de sesión y [App Check](./app-check.md) para certificar las solicitudes. La [referencia de configuración](./configuration.md) explica qué ajustes se aplican en el navegador y cuáles requieren un servidor.

## Importaciones automáticas %{#Auto-imports}%

Nuxt importa automáticamente `useFirestore()` y `useCollection()`, así que puedes omitir la importación desde `vuefire` en el ejemplo anterior. Mantén la importación de `collection` desde `firebase/firestore`.

Consulta [todas las importaciones automáticas](./configuration.md#Auto-imports), incluidos los helpers de usuario de Nuxt que tienen en cuenta cada solicitud.

## Próximos pasos %{#Next-steps}%

- [Filtra y añade tareas](./realtime-data.md) o [sube un archivo](./storage.md).
- [Protege una página de cuenta](./auth.md#Protect-a-route) y [renderízala en el servidor](./ssr.md).
- [Prepara un despliegue](./deployment.md) y [revisa las variables de entorno](./environment-variables.md).

Para ver un ejemplo completo, prueba el [starter del plan Spark](https://github.com/posva/nuxt--vuefire-example-spark-plan) o el [starter del plan Blaze](https://github.com/posva/nuxt--vuefire-example-blaze-plan).
