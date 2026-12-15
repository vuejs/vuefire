---
description: Elige entre hosting estático o un servidor para tu app de Nuxt y configura el acceso a Firebase en el entorno de despliegue.
---

# Desplegar una app de Nuxt %{#Deploy-a-Nuxt-app}%

Elige un tipo de despliegue según el momento en que cada página necesite los datos de Firebase. El hosting estático sirve para páginas públicas y para acceder a Firebase desde el navegador. El renderizado personalizado en el servidor y `/api/__session` requieren un servidor de Nuxt en ejecución.

| Lo que necesitas | Por dónde empezar |
| --- | --- |
| Páginas públicas generadas en tiempo de compilación | [Hosting estático](#Static-hosting) |
| Una single-page app que lee Firebase en el navegador | [Despliegue solo en el cliente](#Client-only-app) |
| Una respuesta inicial distinta para cada visitante | [Despliegue en un servidor](#Server-deployment) |
| Páginas públicas y privadas en una misma app | [Reglas de ruta](#Route-Rules) |

<a id="Spark-plan"></a>

## Hosting estático %{#Static-hosting}%

Genera la app y apunta tu proveedor de hosting a `.output/public`.

```sh
npx nuxt generate
```

Las páginas prerrenderizadas contienen los datos disponibles durante la build. Limítalas al contenido público. VueFire puede escuchar los cambios posteriores una vez que el navegador hidrata la página.

Para [Firebase Hosting](https://firebase.google.com/docs/hosting/quickstart), configura el directorio público en `firebase.json`. Verifica el proyecto y el sitio seleccionados antes de publicar. Para desplegar solo Hosting, usa `firebase deploy --only hosting`. Consulta el [ejemplo del plan Spark](https://github.com/posva/nuxt--vuefire-example-spark-plan).

### App solo de cliente %{#Client-only-app}%

Establece `ssr: false` en `nuxt.config.ts` y ejecuta `npx nuxt generate`. Configura el host para que sirva `index.html` en las rutas del lado del cliente, de modo que funcione una visita directa a una URL anidada. En un host puramente estático, usa Auth en el navegador sin cookies de sesión.

<a id="Blaze-plan"></a>

## Despliegue en un servidor %{#Server-deployment}%

Para un [servidor de Node](https://nuxt.com/docs/4.x/getting-started/deployment), usa Node.js 22 o posterior. Configura el [entorno](./environment-variables.md) antes de compilar. Con el preset predeterminado de Node, previsualiza el resultado en local.

```sh
npm run build
node .output/server/index.mjs
```

En **Firebase App Hosting**, sigue la [guía de despliegue en Firebase de Nuxt](https://nuxt.com/deploy/firebase). Para los plugins del servidor que usan la cuenta de servicio del entorno de ejecución, establece `vuefire.useRole: true` y revisa los permisos de la cuenta. Prueba la [creación de sesiones](./auth.md#Check-the-session-endpoint) en el origen desplegado.

### Firebase Hosting con Cloud Functions %{#Firebase-Hosting-with-Cloud-Functions}%

Si alojas el servidor en Cloud Functions, usa el preset de Nitro para Firebase y configura las reescrituras de Hosting hacia tu función. Sigue las [instrucciones del preset de Nuxt](https://nuxt.com/deploy/firebase) para las rutas de salida, la región y el entorno de ejecución. Consulta el [ejemplo del plan Blaze](https://github.com/posva/nuxt--vuefire-example-blaze-plan).

```sh
npx nuxt build --preset=firebase
```

### Preset de Nitro personalizado %{#Custom-Nitro-Preset}%

Si tu proyecto proporciona un punto de entrada personalizado, selecciona ese preset en `nitro.preset` en lugar de pasar `--preset=firebase`. Comprueba que el nombre de la función exportada coincida con tu reescritura de Hosting. Compila y prueba ese preset concreto antes de desplegar.

## Reglas de ruta %{#Route-Rules}%

Prerrenderiza una página pública solo cuando todos los visitantes deban ver el mismo contenido inicial. Deja las rutas personalizadas en el servidor con verificación de sesión, o renderízalas en el navegador.

```ts
export default defineNuxtConfig({
  routeRules: {
    '/about': { prerender: true },
    '/dashboard/**': { ssr: false },
  },
})
```

## Verificar una versión %{#Verify-a-release}%

- Abre directamente una URL pública y confirma que la primera respuesta tiene el contenido esperado.
- Inicia sesión y recarga una ruta protegida. Comprueba que las respuestas autenticadas incluyen `Cache-Control: private, no-store` y que tu proxy lo respeta.
- Cierra la sesión y vuelve a visitar esa ruta. Comprueba que redirige o muestra el contenido para usuarios sin sesión iniciada.
- Verifica que el proyecto de Firebase es el previsto y asegúrate de que la build desplegada no contiene direcciones de emuladores ni tokens de depuración de App Check.
