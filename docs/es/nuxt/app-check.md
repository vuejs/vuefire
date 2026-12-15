---
description: Configura Firebase App Check en Nuxt VueFire, elige un proveedor de reCAPTCHA y prueba la integración en local.
---

# App Check en Nuxt %{#App-Check-in-Nuxt}%

[Firebase App Check](https://firebase.google.com/docs/app-check) ayuda a los servicios de Firebase a identificar las solicitudes que llegan desde tu app. Úsalo junto con Authentication y las Security Rules. Un token de App Check válido no identifica al usuario que ha iniciado sesión.

## Configurar el proveedor %{#Configure-the-provider}%

Registra tu app web en la consola de Firebase y configura [reCAPTCHA Enterprise](https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider) o [reCAPTCHA v3](https://firebase.google.com/docs/app-check/web/recaptcha-provider). Copia la clave de sitio pública de ese proveedor en tu configuración de Nuxt existente.

```ts
export default defineNuxtConfig({
  vuefire: {
    // Mantén la configuración de tu app web de Firebase, incluido appId.
    appCheck: {
      provider: 'ReCaptchaEnterprise',
      key: 'your-public-site-key',
      isTokenAutoRefreshEnabled: true,
    },
  },
})
```

Para reCAPTCHA v3, usa `provider: 'ReCaptchaV3'` y su clave de sitio correspondiente. El módulo inicializa App Check por ti. No pongas claves secretas en `vuefire.appCheck`, porque Nuxt expone estos ajustes al navegador.

## Renderizado en el servidor %{#Server-rendering}%

El plugin del servidor necesita el [Admin SDK](./environment-variables.md#Admin-SDK) y `vuefire.config.appId`. Verifica que la cuenta pueda firmar tokens. Revisa las solicitudes tanto del primer renderizado en el servidor como de la navegación posterior en el navegador antes de hacer obligatorio App Check en Firebase.

## Tokens de depuración %{#Debug-Tokens}%

Para el desarrollo local, establece `debug: true` dentro de `appCheck`. Abre la consola del navegador y registra el token generado en Firebase, en **App Check → Apps → Administrar tokens de depuración**. Recarga tu app y vuelve a intentar la lectura.

También puedes proporcionar [`FIREBASE_APPCHECK_DEBUG_TOKEN`](./environment-variables.md#AppCheck) en un entorno de desarrollo privado. Las credenciales de depuración llegan al navegador de desarrollo. No compartas los tokens ni las builds de depuración, y revoca cualquier token que haya quedado expuesto. Consulta la [guía del proveedor de depuración de Firebase](https://firebase.google.com/docs/app-check/web/debug-provider).

Las builds de producción desactivan la depuración aunque haya un token de depuración definido. Con emuladores y sin credenciales de Admin explícitas, el módulo desactiva App Check. Una lectura correcta en el emulador no basta por sí sola para verificar que App Check se aplica de forma obligatoria.

Para una app de Vue sin Nuxt, sigue la [configuración del plugin de Vue](/es/guide/app-check.md).
