---
description: Separa los ajustes web públicos de Firebase de las credenciales del servidor y configura las variables de entorno de Nuxt VueFire.
---

# Variables de entorno %{#Environment-variables}%

Nuxt VueFire usa ajustes públicos para inicializar la app web de Firebase y ajustes de servidor independientes para el Admin SDK. Define las variables de despliegue en el host. Nuxt no lee un archivo `.env` local cuando inicias un servidor ya compilado.

## Ajustes públicos de la app web %{#Public-web-app-settings}%

Declara los campos que Nuxt debe sobrescribir. Los strings vacíos de abajo son marcadores de posición. Proporciona los valores correspondientes antes de iniciar la app.

```ts
export default defineNuxtConfig({
  modules: ['nuxt-vuefire'],
  vuefire: {
    config: {
      apiKey: '',
      authDomain: '',
      projectId: '',
      appId: '',
    },
  },
})
```

```dotenv
NUXT_PUBLIC_VUEFIRE_CONFIG_API_KEY=your-web-api-key
NUXT_PUBLIC_VUEFIRE_CONFIG_AUTH_DOMAIN=your-project.firebaseapp.com
NUXT_PUBLIC_VUEFIRE_CONFIG_PROJECT_ID=your-project
NUXT_PUBLIC_VUEFIRE_CONFIG_APP_ID=your-web-app-id
```

Nuxt expone estos valores a través de `useRuntimeConfig().public.vuefire.config`. Para un sitio estático generado, proporciónalos en tiempo de compilación y vuelve a generar el sitio después de cada cambio. Consulta [la configuración en tiempo de ejecución de Nuxt](https://nuxt.com/docs/4.x/guide/going-further/runtime-config).

## Admin SDK %{#Admin-SDK}%

Para las [sesiones con SSR](./auth.md#Session-Cookie) o [App Check en el servidor](./app-check.md#Server-rendering), el módulo decide qué plugins incluir durante la configuración. Proporciona una ruta de credenciales en tiempo de compilación y haz que la credencial esté disponible en el servidor en ejecución, o configura el rol del entorno de ejecución en App Hosting. Añadir una variable después de compilar no basta para añadir un plugin que falta.

- **Desarrollo local**: es preferible usar los [emuladores](./emulators.md). Si necesitas una cuenta de servicio, haz que `GOOGLE_APPLICATION_CREDENTIALS` apunte a un archivo privado fuera de tu repositorio. El módulo resuelve las rutas relativas desde la raíz del proyecto de Nuxt.
- **Firebase App Hosting**: establece `vuefire.useRole: true` y no definas `GOOGLE_APPLICATION_CREDENTIALS` para usar las Application Default Credentials. La cuenta del entorno de ejecución sigue necesitando permiso para las operaciones que actives.
- **Otros hosts**: usa un archivo de credenciales montado o proporciona el JSON de la cuenta de servicio en una sola línea como `GOOGLE_APPLICATION_CREDENTIALS` a través del gestor de secretos de tu host. El JSON en línea tiene prioridad sobre las credenciales de la plataforma.

```dotenv
GOOGLE_APPLICATION_CREDENTIALS=/path/to/private/service-account.json
```

Nunca pongas datos de la cuenta de servicio en `NUXT_PUBLIC_*`, en `vuefire.config` ni en el código del cliente. Mantén los archivos `.env` locales y los de credenciales fuera del control de versiones.

## AppCheck %{#AppCheck}%

En desarrollo, `FIREBASE_APPCHECK_DEBUG_TOKEN` proporciona un [token de depuración registrado](./app-check.md#Debug-Tokens) si `appCheck.debug` no está definido o es `true`. Úsalo solo en un entorno privado. Un `debug: false` explícito desactiva esta sustitución. Las builds de producción desactivan la depuración.

## Utilidades de depuración %{#Debugging-utilities}%

La [detección de emuladores](./emulators.md) se ejecuta de forma predeterminada en desarrollo. En una prueba en modo de producción, establece `VUEFIRE_EMULATORS=true` antes de la build. Ningún otro valor activa la detección, y `vuefire.emulators: false` siempre tiene prioridad.

Para los servicios que indica el Hub, las siguientes variables pueden sobrescribir las direcciones detectadas. Usa el formato `host:port` sin esquema de URL.

| Servicio | Variable |
| --- | --- |
| Firestore | `FIRESTORE_EMULATOR_HOST` |
| Realtime Database | `FIREBASE_DATABASE_EMULATOR_HOST` |
| Authentication | `FIREBASE_AUTH_EMULATOR_HOST` |
| Storage | `FIREBASE_STORAGE_EMULATOR_HOST` |
| Functions | `FIREBASE_FUNCTIONS_EMULATOR_HOST` |

Elimina las sustituciones de prueba antes de compilar y desplegar una app en producción.
