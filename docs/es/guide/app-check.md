---
description: Configura Firebase App Check en una app de Vue con VueFire y prueba las solicitudes verificadas durante el desarrollo local.
---

# Firebase App Check %{#Firebase-App-Check}%

[App Check](https://firebase.google.com/docs/app-check) ayuda a Firebase a verificar las solicitudes que llegan desde tu app. Usa Authentication para identificar a los usuarios y las Security Rules para autorizar sus acciones. En Nuxt, [configura el módulo](/es/nuxt/app-check.md).

## Instalación %{#Installation}%

Registra tu app web en Firebase App Check y elige [reCAPTCHA Enterprise](https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider) o [reCAPTCHA v3](https://firebase.google.com/docs/app-check/web/recaptcha-provider). Proporciona la **clave de sitio pública** del proveedor seleccionado. En una app de Vue 3 creada con Vite, registra el módulo de cliente antes de montar la app.

```js
import { createApp } from 'vue'
import { ReCaptchaEnterpriseProvider } from 'firebase/app-check'
import { VueFire, VueFireAppCheck } from 'vuefire'
import { firebaseApp } from './firebase'
import App from './App.vue'

const app = createApp(App)
app.use(VueFire, {
  firebaseApp,
  modules: [
    VueFireAppCheck({
      provider: new ReCaptchaEnterpriseProvider('your-public-site-key'),
      isTokenAutoRefreshEnabled: true,
      debug: import.meta.env.DEV,
    }),
  ],
})
app.mount('#app')
```

Para v3, importa `ReCaptchaV3Provider` y úsalo con tu clave de sitio de v3. En aplicaciones con SSR, mantén los proveedores específicos del navegador en el punto de entrada del cliente.

Para las lecturas protegidas con SSR, instala `firebase-admin` y configura credenciales de servidor que permitan generar tokens de App Check. Solo en el punto de entrada del servidor, tras instalar VueFire y antes de leer datos, pasa la aplicación Vue de la solicitud y su aplicación web de Firebase con `appId`.

<!-- stable -->
Si usas `vuefire/server` con las versiones **3.1.9 a 3.3.0** de VueFire, instala `consola` por separado.
<!-- end -->

<!-- next -->
A partir de **VueFire 3.4** (aún sin publicar), `consola` se instala automáticamente.
<!-- end -->

```js
import { ensureAdminApp, VueFireAppCheckServer } from 'vuefire/server'

VueFireAppCheckServer(app, ensureAdminApp(), firebaseApp)
```

## Verificar las solicitudes en local y en producción %{#Verify-local-and-deployed-requests}%

En el desarrollo local, registra el token de depuración generado en **consola de Firebase → App Check → Apps → Administrar tokens de depuración**. Recarga la página y prueba una lectura. No compartas los tokens de depuración. Consulta la [guía del proveedor de depuración de Firebase](https://firebase.google.com/docs/app-check/web/debug-provider).

VueFire ignora los ajustes de depuración en producción. Revisa las métricas de App Check de tu dominio desplegado antes de aplicar la protección. Si las solicitudes fallan, verifica el proveedor, la clave de sitio, el dominio registrado y el ID de la app de Firebase.
