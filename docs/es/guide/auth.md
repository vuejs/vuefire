---
description: Registra VueFireAuth, inicia y cierra la sesión de los usuarios, lee el usuario actual de Firebase y protege las rutas de Vue Router.
---

# Firebase Authentication %{#Firebase-Authentication}%

Usa `VueFireAuth()` para seguir al usuario que ha iniciado sesión y los métodos de Firebase Auth para cambiar la sesión. En Nuxt, [activa Auth en el módulo](/es/nuxt/auth.md) y usa los helpers que tienen en cuenta cada solicitud.

## Instalación %{#Installation}%

Activa un proveedor de inicio de sesión en Firebase Authentication. En una app de Vue 3, añade el módulo de Auth al [registrar VueFire](./getting-started.md#Setup).

```js
// src/main.js
import { createApp } from 'vue'
import { VueFire, VueFireAuth } from 'vuefire'
import { firebaseApp } from './firebase'
import App from './App.vue'

const app = createApp(App)
app.use(VueFire, { firebaseApp, modules: [VueFireAuth()] })
app.mount('#app')
```

## Instancia de Auth %{#Auth-instance}%

Usa `useFirebaseAuth()` dentro de setup para acceder a Auth. En el servidor devuelve `null`. Ejecuta los métodos de inicio de sesión del navegador a partir de una acción del usuario.

### Proveedores %{#Providers}%

Para [iniciar sesión con Google](https://firebase.google.com/docs/auth/web/google-signin), activa el proveedor de Google y autoriza el dominio de tu sitio. Este componente usa una ventana emergente.

```vue
<script setup>
import { ref } from 'vue'
import { GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth'
import { useCurrentUser, useFirebaseAuth } from 'vuefire'

const auth = useFirebaseAuth()
const user = useCurrentUser()
const message = ref('')

async function toggleSession() {
  if (!auth) return
  message.value = ''
  try {
    if (user.value) await signOut(auth)
    else await signInWithPopup(auth, new GoogleAuthProvider())
  } catch {
    message.value = 'Could not update your session. Please try again.'
  }
}
</script>

<template>
  <p v-if="user === undefined">Checking sign-in…</p>
  <template v-else>
    <p v-if="user">Hello {{ user.displayName || user.email || user.uid }}</p>
    <button @click="toggleSession">{{ user ? 'Sign out' : 'Sign in with Google' }}</button>
  </template>
  <p v-if="message" role="alert">{{ message }}</p>
</template>
```

Para usar redirecciones, importa `signInWithRedirect` y `getRedirectResult` desde `firebase/auth`. Inicia la redirección en el manejador del clic y lee su resultado cuando el navegador vuelva. Consulta las [recomendaciones de Firebase sobre redirecciones](https://firebase.google.com/docs/auth/web/redirect-best-practices).

## Usuario actual %{#Current-User}%

`useCurrentUser()` devuelve un ref. Usa `user.value` en JavaScript y `user` directamente en las plantillas.

| Valor | Qué mostrar |
| --- | --- |
| `undefined` | Firebase todavía está resolviendo la sesión inicial. |
| `null` | No hay ningún usuario disponible para esta aplicación. Ofrece iniciar sesión. |
| Un objeto de usuario | Usa `uid` para la identidad y `displayName` o `email` como etiqueta. |

Usa el [usuario actual como fuente reactiva](./realtime-data.md#Switch-subscriptions) para iniciar y detener listeners cuando cambie la cuenta.

<!-- next -->
En `main` (aún sin publicar, previsto para VueFire 3.5), `VueFireAuth()` también descarta los datos que conserva VueFire al cerrar sesión o cambiar de cuenta, así que los componentes nuevos ya no empiezan con ellos. La caché propia de Firestore no se borra. Un listener nuevo aún puede recibir de ella documentos de la cuenta anterior antes de que responda el servidor.

Con un SSR propio, si el servidor renderizó la página para un usuario que había iniciado sesión, pasa ese usuario a `VueFireAuth(initialUser)` en el cliente. Si el inquilino es fijo, usa `VueFireAuth({ tenantId, initialUser })`. VueFire descarta sus datos en caché si el usuario no pertenece al inquilino configurado o si la sesión del navegador no coincide. Restaura el estado del renderizado original con `useSSRInitialState()` antes de pasar un estado de reemplazo, ya que VueFire puede descartar el primer payload si la sesión no coincide. Envía un objeto simple con su `uid`, su `tenantId` y los campos que muestre la página, como `displayName`, porque el resultado de `createServerUser()` no se puede serializar. Nuxt lo hace por ti.

Usa `:key="JSON.stringify(user ? [user.tenantId ?? null, user.uid] : null)"` para volver a montar los componentes que muestran datos de la cuenta al cambiar de cuenta. La clave también cambia cuando dos inquilinos usan el mismo UID.
<!-- end -->

### Esperar a que se cargue el usuario %{#Wait-for-the-user-to-be-loaded}%

En el navegador, conserva `VueFireAuth()` para seguir la sesión. Pasar `app` al guard no transfiere la sesión al servidor. Con SSR, crea una aplicación Vue y un router por solicitud. En el servidor, instala VueFire **sin** `VueFireAuth()` para evitar que su listener sobrescriba el usuario verificado. Instala `firebase-admin`, configura las credenciales de Admin y usa una [cookie de sesión de Firebase](https://firebase.google.com/docs/auth/admin/manage-cookies) llamada `__session`.

A partir de **VueFire 3.4**, `consola` se instala automáticamente.

Si usas `vuefire/server` con las versiones **3.1.9 a 3.3.0** de VueFire, instala `consola` por separado.

Para este ejemplo personalizado, sirve la aplicación, las rutas SSR y `/api/session` directamente desde el mismo servidor HTTPS para que reciba tanto `__session` como la cookie de identificación del navegador. Las reescrituras de [Firebase Hosting](https://firebase.google.com/docs/hosting/manage-cache#using_cookies) a Cloud Functions o Cloud Run solo reenvían `__session`, por lo que esta configuración de dos cookies no funciona allí.

Todas las pestañas comparten `__session`. Usa la persistencia local de Auth para mantener la misma cuenta en todas ellas. No uses `browserSessionPersistence` con este flujo de SSR.

El ejemplo anterior con ventana emergente solo gestiona la sesión del navegador. Para SSR, sustituye las llamadas de inicio y cierre de sesión por las siguientes funciones y pasa un token CSRF de tu servidor. Mantén la sesión del navegador abierta después del intercambio de la cookie para que `VueFireAuth()` y el guard del cliente reconozcan al usuario. Espera a que terminen ambos pasos antes de navegar. Si falla alguno, muestra el error y permite reintentarlo. Si falla la creación de la cookie tras iniciar sesión, ofrece un botón aparte que vuelva a llamar a `signInWithSession` con el usuario actual. El botón anterior cerraría la sesión.

Si `__session` caduca mientras la sesión del navegador sigue activa, usa el mismo botón de reintento para solicitar otra cookie sin abrir una nueva ventana. Al cerrar sesión de forma explícita, guarda la hora de cierre en el servidor y exige un `auth_time` verificado posterior a esa hora antes de emitir otra cookie. Otra pestaña todavía podría tener el usuario en caché.

Si el servidor exige un inicio de sesión más reciente, ofrece un botón que llame a `signInWithSession(auth, csrfToken, true)`. Renovar el token de ID por sí solo no cambia `auth_time`. Firebase usa segundos enteros. Si ambas acciones coinciden en el mismo segundo, mantén la comparación estricta y vuelve a autenticarte en el segundo siguiente.

Usa el mismo bloqueo exclusivo en todas las pestañas hasta que terminen la respuesta de la cookie y la actualización de Auth en el navegador. Una segunda acción falla de inmediato y se puede reintentar. Este ejemplo requiere la API Web Locks y `AbortSignal.timeout()` en un contexto seguro. Si se agota el tiempo de espera, obtén un token CSRF nuevo antes de reintentar la operación, ya que el servidor podría haber guardado el cambio.

```js
// client/session.js
import { GoogleAuthProvider, reauthenticateWithPopup, signInWithPopup, signOut } from 'firebase/auth'

async function updateCookie(idToken, csrfToken) {
  const response = await fetch('/api/session', {
    method: 'POST',
    signal: AbortSignal.timeout(10_000),
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
    body: JSON.stringify({ idToken }),
  })
  if (!response.ok) throw new Error('Could not update the server session')
}

function withSessionLock(action) {
  return navigator.locks.request('vuefire-session', { ifAvailable: true }, (lock) => {
    if (!lock) throw new Error('A session change is in progress')
    return action()
  })
}

export async function signInWithSession(auth, csrfToken, reauthenticate = false) {
  return withSessionLock(async () => {
    const provider = new GoogleAuthProvider()
    let user = auth.currentUser
    if (!user || user.tenantId !== auth.tenantId) {
      user = (await signInWithPopup(auth, provider)).user
    } else if (reauthenticate) {
      await reauthenticateWithPopup(user, provider)
    }
    await updateCookie(await user.getIdToken(reauthenticate), csrfToken)
  })
}

export async function signOutWithSession(auth, csrfToken) {
  return withSessionLock(async () => {
    await updateCookie(null, csrfToken)
    await signOut(auth)
  })
}
```

Implementa `POST /api/session` en tu aplicación. Valida el origen de la solicitud y el token CSRF. Para un token de ID verificado de un inicio de sesión reciente, crea una cookie de sesión con el SDK de Admin y establece `__session` con `HttpOnly`, `Secure`, `SameSite=Lax` y `Path=/`. Para `idToken: null`, haz que caduque la misma cookie con `Max-Age=0`, conservando la ruta y el dominio. Confirma el éxito solo después de establecer o eliminar la cookie.

Desactiva ambas acciones durante la solicitud. Para que una respuesta tardía no restaure la sesión, conserva un identificador opaco del navegador en una cookie `HttpOnly` independiente incluso después de cerrar sesión. Vincula el token CSRF a ese identificador y a una versión del servidor. En una operación atómica, comprueba e incrementa la versión y guarda el hash de la nueva cookie `__session` para ese identificador y esa versión. Elimina el hash al cerrar sesión. Rechaza las solicitudes obsoletas y obtén un token CSRF nuevo antes de la siguiente acción. Antes de llamar a `installServerAuth`, el middleware debe ignorar las cookies cuyo hash no coincida con el registro actual del navegador.

En la entrada del servidor, obtén el usuario verificado para cada solicitud.

```js
// server/auth.js
import { getAuth } from 'firebase-admin/auth'
import { VueFire } from 'vuefire'
import {
  AUTH_COOKIE_NAME,
  createServerUser,
  decodeSessionCookie,
  ensureAdminApp,
  VueFireAuthServer,
} from 'vuefire/server'

export async function installServerAuth(app, firebaseApp, cookies) {
  app.use(VueFire, { firebaseApp })
  const admin = ensureAdminApp()
  const claims = await decodeSessionCookie(cookies[AUTH_COOKIE_NAME], admin)
  const user = claims ? createServerUser(await getAuth(admin).getUser(claims.uid)) : null
  VueFireAuthServer(firebaseApp, app, user)
}
```

En la entrada asíncrona del servidor, llama a `await installServerAuth(app, firebaseApp, cookies)` con las cookies ya analizadas antes de registrar el guard o iniciar la navegación. Si falta la cookie o no es válida, el usuario será `null`. Esto proporciona el usuario de VueFire al guard sin iniciar sesión en el SDK web de Firebase en el servidor.

`getCurrentUser()` espera hasta que se resuelve el estado inicial. Registra un guard de Vue Router después de instalar VueFire y antes de `app.use(router)` para que cubra la primera navegación. El ejemplo supone un router ya configurado y una página pública `/login`. Pasa la aplicación Vue creada para esta solicitud para que el guard encuentre la aplicación Firebase correcta incluso sin un contexto de inyección.

```js
import { getCurrentUser } from 'vuefire'

router.beforeEach(async (to) => {
  if (!to.meta.requiresAuth) return
  const user = await getCurrentUser(undefined, app)
  if (!user) return '/login'
})
```

Un guard se ejecuta al navegar. Para reaccionar a un cierre de sesión en una página que ya está abierta, observa `useCurrentUser()` desde esa página o desde un layout. Aplica los permisos sobre los datos en las [Firebase Security Rules](https://firebase.google.com/docs/rules).

## Personalizar las dependencias de Auth %{#Customize-Auth-dependencies}%

Sustituye `VueFireAuth()` en el array de módulos por `VueFireAuthWithDependencies()` si necesitas controlar la persistencia o el resolver de ventanas emergentes. Por ejemplo, para mantener la sesión del navegador en una sola pestaña, importa estas dependencias y usa `authModule` en el array.

Usa este ejemplo solo para la autenticación del lado del cliente. Con cuentas distintas por pestaña, la cookie compartida puede hacer que el servidor muestre datos de otro usuario.

```js
import { VueFireAuthWithDependencies } from 'vuefire'
import { browserPopupRedirectResolver, browserSessionPersistence } from 'firebase/auth'

const authModule = VueFireAuthWithDependencies({
  dependencies: {
    persistence: [browserSessionPersistence],
    popupRedirectResolver: browserPopupRedirectResolver,
  },
})
```

Consulta las [dependencias de Firebase Auth](https://firebase.google.com/docs/auth/web/custom-dependencies) para otros entornos.

## Elegir un inquilino de Auth %{#Choose-an-Auth-tenant}%

Con VueFire 3.4, asigna `auth.tenantId = 'tenant-a'` en el navegador antes de iniciar sesión, también después de cada recarga. Si cambias `tenantId`, `auth.currentUser` sigue conectado. Para separar las sesiones guardadas, usa [una aplicación de Firebase con un nombre distinto](https://docs.cloud.google.com/identity-platform/docs/multi-tenancy-authentication) por inquilino y un solo inquilino por instancia de Auth.

Para SSR, lee `tenantId` de la configuración del servidor. Usa `const tenantAuth = getAuth(admin).tenantManager().authForTenant(tenantId)` para verificar los tokens de ID, crear y verificar las cookies de sesión y llamar a `getUser(uid)`. Nunca recurras a una cuenta del proyecto con el mismo UID. Separa las cookies `__session`, por ejemplo, con un host distinto por inquilino.

En VueFire 3.4, sustituye las declaraciones de `claims` y `user` en `installServerAuth()`. Verifica la cookie con `tenantAuth.verifySessionCookie(cookie, true)` y carga el usuario con `tenantAuth.getUser(claims.uid)`. Si falta la cookie o falla la verificación, asigna `null` a `user` y omite la consulta.

<!-- next -->
En `main` (aún sin publicar, previsto para VueFire 3.5), puedes elegir el inquilino al registrar VueFire en el navegador.

```js
app.use(VueFire, {
  firebaseApp,
  modules: [VueFireAuth({ tenantId: 'tenant-a' })],
})
```

`VueFireAuth(initialUser)` sigue funcionando. Con `VueFireAuthWithDependencies()`, pasa `tenantId` al mismo nivel que `dependencies`. Si el usuario inicial o restaurado pertenece a otro inquilino o no tiene ninguno, `useCurrentUser().value` devuelve `null`. VueFire mantiene la sesión del SDK. Comprueba `auth.currentUser?.tenantId` antes de usar un usuario que ya haya iniciado sesión en el SDK.

En `main`, `decodeSessionCookie()` rechaza las cookies de inquilino si omites el ID del inquilino esperado. En la función `installServerAuth()` anterior, sustituye las declaraciones de `claims` y `user` por estas líneas.

```js
const tenantId = 'tenant-a'
const tenantAuth = getAuth(admin).tenantManager().authForTenant(tenantId)
const claims = await decodeSessionCookie(cookies[AUTH_COOKIE_NAME], admin, true, tenantId)
const user = claims ? createServerUser(await tenantAuth.getUser(claims.uid)) : null
```
<!-- end -->
