---
description: Activa Firebase Authentication en Nuxt y usa cookies de sesión para identificar a los usuarios autenticados durante el renderizado en el servidor.
---

# Autenticación en Nuxt %{#Authentication-in-Nuxt}%

Usa `auth: true` para seguir el inicio de sesión. Para identificar al usuario durante el SSR, configura [las credenciales del Admin SDK](./getting-started.md#Configuring-the-Admin-SDK) o inicia los [emuladores](./emulators.md).

En `nuxt-vuefire` 1.3, sin ellos, el servidor renderiza de forma anónima y el inicio de sesión funciona en el navegador.

Si una solicitud directa a una página privada también debe identificar al usuario, [activa las cookies de sesión](#Session-Cookie). Mantén la configuración web de Firebase de [Primeros pasos](./getting-started.md#Configuration).

```ts
export default defineNuxtConfig({
  modules: ['nuxt-vuefire'],
  vuefire: {
    config: { /* los ajustes de tu app web de Firebase */ },
    auth: true,
  },
})
```

## Iniciar y cerrar sesión %{#Sign-in-and-sign-out}%

Activa Google como proveedor en Firebase Authentication y añade el dominio de tu app a los dominios autorizados. Usa el [emulador de Auth](./emulators.md) para probar el flujo en local. El módulo importa automáticamente los helpers de usuario. Importa los métodos de inicio de sesión desde `firebase/auth`.

```vue
<script setup>
import { GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth'

const auth = useFirebaseAuth()
const user = useCurrentUser()
const message = ref('')

async function toggleSession() {
  if (!auth) return
  message.value = ''
  try {
    if (user.value) {
      await signOut(auth)
    } else {
      await signInWithPopup(auth, new GoogleAuthProvider())
    }
  } catch {
    message.value = 'Could not update your session. Please try again.'
  }
}
</script>

<template>
  <p v-if="user">Signed in as {{ user.displayName || user.email || user.uid }}</p>
  <button @click="toggleSession">{{ user ? 'Sign out' : 'Sign in with Google' }}</button>
  <p v-if="message" role="alert">{{ message }}</p>
</template>
```

`useFirebaseAuth()` devuelve `null` en el servidor. Usa `useCurrentUser()` para obtener los datos reactivos del perfil. Durante la hidratación, el perfil inicial contiene campos como `uid` y `displayName`. Espera a Firebase Auth en el navegador antes de llamar a métodos que necesiten un usuario de Firebase completo.

## Proteger una ruta %{#Protect-a-route}%

`getCurrentUser()` espera al estado inicial de Auth. Usa la importación automática de Nuxt en un componente, un plugin o un middleware de ruta para que el servidor lea la solicitud actual. Fuera de esos contextos, llámalo dentro de `nuxtApp.runWithContext()`.

En una app con SSR, activa las [cookies de sesión](#Session-Cookie) antes de usar este middleware. Con autenticación solo en el navegador, úsalo en rutas renderizadas en el cliente. Crea `app/middleware/auth.ts` (`middleware/auth.ts` en Nuxt 3).

```ts
export default defineNuxtRouteMiddleware(async () => {
  const user = await getCurrentUser()
  if (!user) return navigateTo('/login')
})
```

Aplica el middleware a una página privada, por ejemplo `app/pages/account.vue`. Deja pública la página de inicio de sesión para evitar un bucle de redirecciones.

```vue
<script setup>
definePageMeta({ middleware: ['auth'] })
const user = useCurrentUser()
</script>

<template>
  <p v-if="user">Account {{ user.uid }}</p>
</template>
```

El middleware controla la navegación. Aplica el control de acceso a los datos con las [Firebase Security Rules](https://firebase.google.com/docs/rules) y verifica la autorización por separado en los endpoints del servidor. Para gestionar el cierre de sesión mientras una página privada ya está abierta, observa al usuario en el setup de la página.

```ts
watch(user, (current, previous) => {
  if (previous && !current) return navigateTo('/login')
})
```

### Redirección al recargar la página %{#Redirects-on-reload}%

Si puedes abrir `/account` con `<NuxtLink>` pero acabas en `/login` al recargar la página o acceder directamente a la URL, revisa las `routeRules` de `nuxt.config.ts`. Al prerenderizar una página, Nuxt ejecuta el middleware durante la compilación, sin una sesión de usuario. El HTML generado puede incluir la redirección aunque hayas activado las cookies de sesión.

Excluye del prerenderizado cada ruta protegida. Con la configuración predeterminada, `nuxt generate` puede seguir un enlace a `/account` y prerenderizar la página incluso sin la regla `'**': { prerender: true }`.

- Para **SSR**, usa `'/account': { prerender: false }`. Necesitas un servidor Nuxt en ejecución con [el Admin SDK configurado y las cookies de sesión activadas](#Session-Cookie).
- Si usas **Auth solo en el navegador**, configura `'/account': { prerender: false, ssr: false }`. En un alojamiento estático, configura una regla de reescritura para que las solicitudes a `/account` reciban el archivo `200.html` generado por Nuxt. Usa `index.html` solo si [toda la app se renderiza en el cliente](./deployment.md#Client-only-app).

## Personalizar tus dependencias de Auth %{#Customizing-your-Auth-dependencies}%

```ts
export default defineNuxtConfig({
  vuefire: {
    // Mantén aquí la configuración de tu app web.
    auth: {
      enabled: true,
      persistence: ['browserSession'],
    },
  },
})
```

- El valor predeterminado de `persistence` es `['indexedDBLocal', 'browserLocal']`. Usa `browserSession` para una persistencia limitada a la pestaña o `inMemory` para evitar el almacenamiento persistente del navegador.
- El valor predeterminado de `popupRedirectResolver` es `'browser'`. Establécelo en `false` solo si no usas el inicio de sesión con ventana emergente o con redirección.
- El valor predeterminado de `errorMap` es `'debug'` en desarrollo y `'prod'` en producción. Establécelo en `false` para omitir el mapa de errores explícito.

Consulta las [dependencias de Firebase Auth](https://firebase.google.com/docs/auth/web/custom-dependencies) para ver las opciones subyacentes del SDK.

## Cookie de sesión %{#Session-Cookie}%

Activa el SSR y [configura el Admin SDK](./getting-started.md#Configuring-the-Admin-SDK). La cuenta de servicio necesita permiso para leer los usuarios de Auth y crear cookies de sesión. Si usas la firma remota, activa la IAM Service Account Credentials API y concede el permiso de firma adecuado, como se describe en la [guía de tokens personalizados de Firebase](https://firebase.google.com/docs/auth/admin/create-custom-tokens#iam_api_not_enabled).

```ts
export default defineNuxtConfig({
  vuefire: {
    // Mantén aquí la configuración de tu app web y los ajustes del Admin SDK.
    auth: { enabled: true, sessionCookie: true },
  },
})
```

El módulo envía un ID token reciente a `/api/__session` y guarda la sesión resultante en la cookie `__session`. En la siguiente solicitud de página, el servidor verifica la cookie antes de renderizar. Cierra la sesión para borrarla.

<!-- next -->
**Inquilinos de Auth en `main` (sin publicar, previsto para Nuxt VueFire 1.4 y VueFire 3.5).** Nuxt VueFire 1.3 verifica las cookies a nivel de proyecto. Si usas sesiones de inquilino con VueFire 3.4, actualiza ambos paquetes a la vez. Si solo actualizas Core, el servidor puede mostrar la página de invitado durante el SSR aunque el usuario haya iniciado sesión.

Define un `tenantId` fijo por despliegue en `nuxt.config.ts`. El navegador y el servidor lo usan para iniciar sesión y verificar las sesiones. Nunca tomes el ID del inquilino de una petición del cliente. Usa un host distinto para cada inquilino y limita `__session` a ese host.

Para usar cookies de sesión, la aplicación web y el SDK de Admin deben usar el mismo proyecto de Firebase en tiempo de ejecución. Si `config.projectId` y `admin.options.projectId` difieren después de aplicar las variables de entorno, el servidor no crea la sesión y muestra la página como invitado. Si no defines `admin.options.projectId`, comprueba también el proyecto de `FIREBASE_CONFIG`.

```ts
export default defineNuxtConfig({
  vuefire: {
    // Mantén aquí la configuración de tu app web y los ajustes del Admin SDK.
    auth: { tenantId: 'tenant-a', sessionCookie: true },
  },
})
```

Omite `sessionCookie` si solo necesitas iniciar sesión en el navegador. Sin `tenantId`, el servidor solo acepta sesiones del proyecto. Si Firebase restaura un usuario que no pertenece al inquilino configurado, `useCurrentUser().value` devuelve `null`, aunque la sesión siga activa en el SDK. Comprueba `auth.currentUser?.tenantId` antes de usar directamente el usuario del SDK.

Si eliminas `tenantId` en el mismo host, `useCurrentUser()` puede seguir mostrando en el navegador al usuario del inquilino anterior mientras el servidor lo trata como invitado. Comprueba también el inquilino en el middleware.

Antes de cambiar o eliminar `tenantId` o de cerrar la sesión de un usuario anónimo, [vincula una credencial de inicio de sesión](https://firebase.google.com/docs/auth/web/anonymous-auth) en el inquilino original con `await linkWithCredential(user, credential)`. Cierra la sesión solo si la vinculación se completa correctamente. Para volver a iniciar sesión, usa el `tenantId` original. Si ya lo cambiaste o eliminaste, restablece el valor original antes de vincular la credencial o volver a iniciar sesión. La vinculación no transfiere los datos a otro inquilino.

Tras una redirección, Firebase puede iniciar la sesión antes de que el servidor establezca la cookie. Si esa operación falla o se agota el tiempo de espera, Nuxt interrumpe el arranque. El navegador puede mantener la sesión iniciada mientras el servidor muestra la página como invitado o con la sesión anterior. Comprueba el endpoint de sesión y recarga la página para volver a intentarlo.

Si falla una redirección y Firebase vuelve al estado de invitado, Nuxt borra la sesión usada para SSR solo si la cookie sigue siendo la misma. Si es posible, sitúa el endpoint de sesión dentro de la ruta de la cookie. De lo contrario, deja que Nuxt gestione la solicitud `POST` interna bajo la ruta de la página renderizada para comprobar y borrar la cookie en una sola solicitud.

Despliega el nuevo endpoint de sesión antes que el nuevo cliente. Un servidor anterior puede ignorar `X-VueFire-Verify-Only: 1` y establecer `__session` antes de que Firebase acepte el inicio de sesión por redirección. El SSR puede mostrar al usuario como autenticado aunque el inicio de sesión falle en el navegador. Para revertir el despliegue, restaura primero el cliente anterior. Mantén el nuevo endpoint hasta que se hayan recargado o cerrado todas las pestañas que usaban el cliente más reciente.

Si usas cookies de sesión, ejecuta `await signOut(auth)` antes de cambiar de inquilino o de pasar de una cuenta de inquilino a una del proyecto o viceversa. Una vez que Firebase restaura al usuario en `auth.currentUser`, VueFire bloquea el cambio directo con `auth/login-blocked`. Cierra la sesión antes de llamar a `signInWithRedirect`, ya que Firebase puede procesar la redirección antes de restaurar al usuario. Firebase puede devolver el usuario anónimo actual sin intentar iniciar otra sesión.

Si un proxy inverso reserva `/api`, en `main` (aún sin publicar) puedes configurar `auth: { sessionCookie: { endpoint: '/mint' } }`. La ruta debe empezar por `/` y es relativa a `app.baseURL` de Nuxt. Usa solo letras ASCII, dígitos, guiones bajos y guiones en cada segmento. Dirige la ruta resultante a Nuxt en el mismo origen. El nombre y la ruta de la cookie no cambian.

Al desplegar o revertir un cambio de ruta, dirige las solicitudes `POST` de la ruta anterior y de la nueva al controlador de sesión hasta que se hayan recargado todas las pestañas abiertas. Los clientes antiguos pueden interpretar una página HTML de respaldo con estado `200` como un cierre de sesión correcto, aunque la cookie de sesión siga presente.
<!-- end -->

Espera a que termine cada inicio o cierre de sesión antes de iniciar otro.

**A partir de `nuxt-vuefire` 1.3.0**, Firebase rechaza el inicio de sesión con `auth/login-blocked` si otro inicio o cierre de sesión lo sustituye mientras el módulo prepara la solicitud de la cookie. El módulo no puede cancelar el inicio de sesión mientras Firebase comprueba las credenciales. Gestiona el error antes de redirigir al usuario.

De forma predeterminada, la cookie usa `secure: true`, `httpOnly: true`, `sameSite: 'lax'` y `path: '/'`. La sesión de Firebase dura cinco días. Pasar un objeto de opciones con `maxAge` en segundos solo cambia la duración de la cookie en el navegador. Una cookie más larga no puede ampliar la sesión de Firebase.

**Las comprobaciones de revocación están activadas de forma predeterminada.** La verificación añade una consulta del usuario para las cookies válidas. Una sesión revocada, un usuario desactivado o eliminado, o una verificación fallida dan lugar a un renderizado sin sesión iniciada. Establecer `sessionCookie: { checkRevoked: false }` omite esa consulta y puede dejar utilizables las sesiones revocadas hasta que caduquen. Las sesiones nuevas siempre comprueban la revocación. `decodeSessionCookie()` de `vuefire/server` usa el mismo valor predeterminado. Consulta [la gestión de sesiones de Firebase](https://firebase.google.com/docs/auth/admin/manage-cookies).

## Comprobar el endpoint de sesión %{#Check-the-session-endpoint}%

Inicia sesión, recarga una página protegida y luego cierra la sesión. Revisa el estado de `POST /api/__session` en el panel de red del navegador. Evita registrar tokens o cookies en los logs.

<!-- next -->
Con la ruta personalizada de `main`, revisa en su lugar `POST /mint` o `POST /store/mint` si `app.baseURL` es `/store/`.

El cliente de `main` solo acepta `201` al establecer la cookie y `204` al borrarla. Si se bloquea el inicio o el cierre de sesión, recarga la aplicación y vuelve a intentarlo.
<!-- end -->

| Estado HTTP | Qué significa |
| --- | --- |
| 201 | El servidor ha establecido una cookie de sesión. |
| 204 | El servidor ha borrado la cookie al cerrar la sesión. |
| 401 | El ID token no era válido o se emitió hace más de cinco minutos. Vuelve a iniciar sesión para obtener un token nuevo. |
| 403 | Comprueba el tipo de contenido JSON y las cabeceras de solicitud del mismo origen. |
| 404 | Verifica que el SSR, Auth, `sessionCookie` y las credenciales de Admin o la detección de emuladores estuvieran activados cuando Nuxt compiló la app. |
| 500 | Verifica la configuración y los permisos del Admin SDK. Los fallos de verificación inesperados conservan la cookie existente. |

Detrás de un proxy inverso, reenvía el host y el protocolo originales en `X-Forwarded-Host` y `X-Forwarded-Proto`. El módulo los usa al comparar orígenes si el navegador omite `Sec-Fetch-Site`.
