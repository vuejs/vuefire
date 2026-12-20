---
description: Actualiza a nuxt-vuefire 1.3 con VueFire 3.4 y revisa los requisitos de Node.js, la configuración del módulo y el renderizado en el servidor.
---

# Actualizar a Nuxt VueFire 1.3 %{#Upgrade-to-Nuxt-VueFire-1-2}%

**Nuxt VueFire 1.3** comprueba que uses Nuxt 3.6.2 o posterior. Actualiza `nuxt-vuefire` y `vuefire` a la vez. El módulo 1.3 requiere Node.js 22 o posterior y una versión estable de VueFire a partir de la 3.4.0. Comprueba los [requisitos de instalación](./getting-started.md#Installation) de tus entornos de ejecución local, de CI y de despliegue.

```sh
npm install nuxt-vuefire@1.3.0 vuefire@3.4.0
```

Puedes mantener la versión actual del SDK si cumple los [rangos de las dependencias peer](./getting-started.md#Installation).

Si la versión de Nuxt es inferior al mínimo declarado por el módulo instalado, Nuxt desactiva VueFire y muestra «Module `vuefire` is disabled». Una importación explícita como `import { useCurrentUser } from '#imports'` puede hacer que falle la compilación.

Revisa tu app en desarrollo y en producción. Si usas Firestore, recarga una página renderizada en el servidor y verifica que los timestamps siguen teniendo sus métodos después de la [hidratación](./ssr.md#What-runs-where).

- Si usas [cookies de sesión](./auth.md#Session-Cookie), gestiona `auth/login-blocked` antes de redirigir. Si se inicia o cierra otra sesión mientras se prepara la cookie, el inicio de sesión anterior puede interrumpirse.
- Mantén activados los [controladores de la carga útil de Firestore](./configuration.md#Firestore-payloads) si la carga útil puede incluir valores de Firestore. Si solo usas Auth, puedes configurar `firestorePayload: false`.

## Revisar el código que se ejecuta en el servidor %{#Check-code-that-runs-on-the-server}%

- Llama a `useCurrentUser()` y `getCurrentUser()` en el contexto actual de Nuxt. Mueve las llamadas a nivel de módulo al setup, a un middleware o a plugins.
- Usa el perfil hidratado para mostrar datos. El código que lee un ID token o llama a métodos del usuario de Firebase debe esperar a la instancia de Auth del navegador. El payload del usuario en el SSR ya no contiene tokens ni la clave de API.
- Si gestionas el SSR manualmente fuera de Nuxt, revisa las [notas de migración de VueFire 3.3](https://github.com/vuejs/vuefire/blob/v3.3.0/CHANGELOG.md). El módulo de Nuxt ya proporciona la app de Vue para el aislamiento de solicitudes.

## Revisar las sesiones y el despliegue %{#Check-sessions-and-deployment}%

1. Confirma que el servidor puede leer los usuarios de Firebase Auth. Las [comprobaciones de revocación de sesiones](./auth.md#Session-Cookie) están activadas de forma predeterminada.
2. Si procesas las respuestas de `/api/__session` en tu código, actualiza las comprobaciones al migrar desde la versión 1.1. Desde Nuxt VueFire 1.2, los tokens de ID de más de cinco minutos reciben `401` (antes `301`) y los errores al crear la cookie devuelven `500` (antes `401`). Las solicitudes del navegador deben enviar JSON desde el mismo origen. Detrás de un proxy inverso, reenvía `X-Forwarded-Host` y `X-Forwarded-Proto` para que la [comprobación del origen](./auth.md#Check-the-session-endpoint) vea el host público.
3. Recarga una página autenticada y comprueba que incluye `Cache-Control: private, no-store`. Cierra la sesión y vuelve a recargar para confirmar que los datos privados han desaparecido.
4. En las pruebas privadas en modo de producción, sustituye `VUEFIRE_EMULATORS=1` por `VUEFIRE_EMULATORS=true`. Quita la variable para el despliegue. Las builds de producción ignoran los ajustes de depuración de App Check.

Para ver el historial completo de versiones, consulta el [changelog de Nuxt VueFire](https://github.com/vuejs/vuefire/blob/nuxt-vuefire%401.3.0/packages/nuxt/CHANGELOG.md).
