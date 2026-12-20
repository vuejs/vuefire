---
description: Actualiza a nuxt-vuefire 1.2 con VueFire 3.3 y revisa los requisitos de Node.js, la configuración del módulo y el renderizado en el servidor.
---

# Actualizar a Nuxt VueFire 1.2 %{#Upgrade-to-Nuxt-VueFire-1-2}%

<!-- next -->
Para probar [Nuxt VueFire 1.3 (sin publicar)](./getting-started.md#Installation), sigue los pasos de instalación en lugar de usar el comando de la versión estable que aparece más abajo.
<!-- end -->

Comprueba tu versión de Nuxt directamente. `nuxt-vuefire@1.2.0` declaraba Nuxt 3.1.0 como mínimo.

<!-- next -->
**Nuxt VueFire 1.3 (aún sin publicar)** comprueba que uses Nuxt 3.6.2 o posterior.
<!-- end -->

Si la versión de Nuxt es inferior al mínimo declarado por el módulo instalado, Nuxt desactiva VueFire y muestra «Module `vuefire` is disabled». Una importación explícita como `import { useCurrentUser } from '#imports'` puede hacer que falle la compilación.

Revisa tu app en desarrollo y en producción. Si usas Firestore, recarga una página renderizada en el servidor y verifica que los timestamps siguen teniendo sus métodos después de la [hidratación](./ssr.md#What-runs-where).

Actualiza `nuxt-vuefire` y `vuefire` a la vez. El módulo 1.2 requiere Node.js 22 o posterior y una versión estable de VueFire a partir de la 3.3.0. Comprueba los [requisitos de instalación](./getting-started.md#Installation) de tus entornos de ejecución local, de CI y de despliegue.

Para pasar de 1.1.x a 1.2.0, instala estas versiones. Si ya usas 1.2.0, omite este comando.

```sh
npm install nuxt-vuefire@1.2.0 vuefire@3.3.0
```

Estas versiones añaden compatibilidad con Firebase 13 y Firebase Admin 14. Puedes mantener la versión actual del SDK si cumple los [rangos de las dependencias peer](./getting-started.md#Installation).

## Revisar el código que se ejecuta en el servidor %{#Check-code-that-runs-on-the-server}%

- Llama a `useCurrentUser()` y `getCurrentUser()` en el contexto actual de Nuxt. Mueve las llamadas a nivel de módulo al setup, a un middleware o a plugins.
- Usa el perfil hidratado para mostrar datos. El código que lee un ID token o llama a métodos del usuario de Firebase debe esperar a la instancia de Auth del navegador. El payload del usuario en el SSR ya no contiene tokens ni la clave de API.
- Si gestionas el SSR manualmente fuera de Nuxt, revisa las [notas de migración de VueFire 3.3](https://github.com/vuejs/vuefire/blob/v3.3.0/CHANGELOG.md). El módulo de Nuxt ya proporciona la app de Vue para el aislamiento de solicitudes.

## Revisar las sesiones y el despliegue %{#Check-sessions-and-deployment}%

1. Confirma que el servidor puede leer los usuarios de Firebase Auth. Las [comprobaciones de revocación de sesiones](./auth.md#Session-Cookie) están activadas de forma predeterminada.
2. Actualiza el código que interpreta las respuestas de `/api/__session`. Ahora los tokens caducados devuelven `401` y los fallos al crear la cookie devuelven `500`. Las solicitudes del navegador deben enviar JSON desde el mismo origen. Detrás de un proxy inverso, reenvía `X-Forwarded-Host` y `X-Forwarded-Proto` para que la [comprobación del origen](./auth.md#Check-the-session-endpoint) vea el host público.
3. Recarga una página autenticada y comprueba que incluye `Cache-Control: private, no-store`. Cierra la sesión y vuelve a recargar para confirmar que los datos privados han desaparecido.
4. En las pruebas privadas en modo de producción, sustituye `VUEFIRE_EMULATORS=1` por `VUEFIRE_EMULATORS=true`. Quita la variable para el despliegue. Las builds de producción ignoran los ajustes de depuración de App Check.

Para ver el historial completo de versiones, consulta el [changelog de Nuxt VueFire](https://github.com/vuejs/vuefire/blob/nuxt-vuefire%401.2.0/packages/nuxt/CHANGELOG.md).
