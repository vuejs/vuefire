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
| `null` | El usuario no ha iniciado sesión. Ofrécele iniciarla. |
| Un objeto de usuario | Usa `uid` para la identidad y `displayName` o `email` como etiqueta. |

Usa el [usuario actual como fuente reactiva](./realtime-data.md#Switch-subscriptions) para iniciar y detener listeners cuando cambie la cuenta.

### Esperar a que se cargue el usuario %{#Wait-for-the-user-to-be-loaded}%

En el navegador, conserva `VueFireAuth()` para seguir la sesión. Pasar `app` al guard no transfiere la sesión al servidor. Con SSR, crea una aplicación Vue y un router por solicitud. En el servidor, instala VueFire **sin** `VueFireAuth()` para evitar que su listener sobrescriba el usuario verificado. Instala `firebase-admin` y `consola`, configura las credenciales de Admin y usa una [cookie de sesión de Firebase](https://firebase.google.com/docs/auth/admin/manage-cookies) llamada `__session`.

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
