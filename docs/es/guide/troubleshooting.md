---
description: Diagnostica resultados vacíos, lecturas denegadas, problemas de inicio de sesión y de hidratación en VueFire con un pequeño ejemplo local.
---

# Solución de problemas en VueFire %{#Troubleshoot-VueFire}%

Empieza con un componente pequeño y un registro conocido. Reproduce el problema con los [emuladores locales](/es/cookbook/prototyping.md) o con un proyecto de prueba antes de cambiar reglas o credenciales.

## Una lista está vacía %{#A-list-is-empty}%

1. Revisa primero `pending` y `error`. Un array vacío puede significar que la primera lectura aún está en curso o que se ha denegado el acceso. Consulta [los estados de carga](/es/cookbook/loading-state.md).
2. Verifica el ID del proyecto y la base de datos. Una colección de Firestore llamada `todos` y una ruta de Realtime Database llamada `todos` son fuentes distintas.
3. Compara la consulta con un registro que tengas permiso para leer. Un filtro booleano por `false` excluye el string `"false"` y los campos que no existen. Revisa en el error de Firebase si hace falta algún índice.

## Una escritura desaparece %{#A-write-disappears}%

Cambiar un ref de Vue no guarda los datos en Firebase. Usa una [escritura del SDK](./writing-data.md) y espera a su promesa. Una escritura rechazada puede aparecer brevemente en un listener local antes de que Firebase la revierta. Gestiona el error de escritura por separado del error de lectura.

## La navegación muestra el documento anterior %{#Navigation-shows-the-previous-document}%

Crear una referencia a un documento una sola vez captura el parámetro de ruta actual. Pasa a la vinculación un ref computado o un getter para que pueda volver a suscribirse. Devuelve `null` hasta que el ID esté disponible. Consulta [cómo cambiar de suscripción](./realtime-data.md#Switch-subscriptions).

## La autenticación se pierde al recargar %{#Authentication-is-missing-on-reload}%

Instala `VueFireAuth()` antes de la primera navegación. Espera a `getCurrentUser()` antes de decidir si rediriges. Un servidor no puede leer el estado local de Auth del navegador. En Nuxt, revisa las [cookies de sesión](/es/nuxt/auth.md#Session-Cookie).

## El HTML del servidor no coincide con el del navegador %{#Server-HTML-differs-from-the-browser}%

Comprueba que cada solicitud tenga su propia app de Vue, que el cliente restaure el estado antes de montar la app y que las consultas usen [claves de SSR distintas](./ssr.md#Manual-SSR-keys). No guardes datos privados en un ref compartido a nivel de módulo.

## Un archivo no se descarga %{#A-file-does-not-download}%

Verifica `storageBucket`, la ruta del objeto (incluidas mayúsculas y minúsculas) y los permisos de lectura del usuario. Si has sustituido el objeto fuera de la app, llama a `refresh()` en la [vinculación de la URL](./storage.md#Downloading-Files).

## Informar de un problema reproducible %{#Report-a-reproducible-problem}%

Incluye las versiones de Vue, VueFire, Firebase y, si procede, Nuxt; el componente más pequeño que reproduzca el problema; el modo de renderizado y el resultado esperado. Elimina los datos privados, los tokens y las credenciales de cuentas de servicio antes de [abrir un issue](https://github.com/vuejs/vuefire/issues).
