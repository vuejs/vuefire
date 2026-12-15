---
description: Conecta Nuxt VueFire con la Firebase Local Emulator Suite y prueba en local la autenticación, los datos y las Security Rules.
---

# Emuladores locales %{#Local-emulators}%

Usa la Firebase Local Emulator Suite para probar el inicio de sesión, editar datos de prueba y poner a prueba las Security Rules. Nuxt VueFire detecta los servicios en ejecución durante la configuración del módulo. No inicia los emuladores.

## Inicia Firebase primero %{#Start-Firebase-first}%

1. [Instala Firebase CLI y los requisitos previos de los emuladores](https://firebase.google.com/docs/emulator-suite/install_and_configure). Ejecuta `firebase init emulators` en tu proyecto y selecciona los servicios que quieras. Configura reglas locales para los datos que vayas a leer y escribir.
2. Usa un ID de proyecto de demostración, como `demo-vuefire`, tanto para la CLI como para `vuefire.config.projectId`. Así mantienes las pruebas separadas de los datos del proyecto real. Define `databaseURL` y `storageBucket` cuando pruebes esos servicios.
3. En un terminal, inicia los emuladores seleccionados. Quita del comando los servicios que no uses.

```sh
firebase emulators:start --project demo-vuefire --only auth,firestore,database,storage
```

Cuando la CLI indique que los emuladores están listos, inicia Nuxt en un segundo terminal.

```sh
npm run dev
```

Busca `Enabling firestore emulator` y mensajes similares en los logs de Nuxt. Confirma el proyecto y los puertos antes de escribir datos. En la Emulator UI, añade un documento en `todos` con `text` igual a `Buy milk` y `done` igual a `false`. La [lista filtrada](./realtime-data.md#Filter-a-Firestore-collection) debería actualizarse.

## Cómo funciona la detección %{#How-discovery-works}%

Durante el desarrollo, el módulo consulta al Emulator Hub en `http://127.0.0.1:4400/emulators` por Auth, Firestore, Realtime Database, Functions y Storage. Se conecta a los servicios que indica el Hub. Aun así, tienes que [activar Auth](./auth.md) para usar los composables de Auth.

Con [cookies de sesión](./auth.md#Session-Cookie) y sin credenciales de Admin, establece también `vuefire.admin.options.projectId` con el ID del proyecto del emulador, por ejemplo `demo-vuefire`. Sin él, puede que el servidor no verifique la cookie de sesión y renderice a los usuarios autenticados como si no hubieran iniciado sesión.

Si no se puede acceder al Hub, la app puede recurrir a los servicios de Firebase configurados. Reinicia Nuxt si inicias o cambias los emuladores después de que Nuxt se haya cargado. Revisa la respuesta del Hub si falta algún servicio. Un archivo `firebase.json` por sí solo no conecta el SDK.

Si el Hub está en otro host, establece `vuefire.emulators.host` con su nombre de host. Tanto el navegador como el servidor deben poder acceder a las direcciones de los servicios que indica el Hub. Para desactivar la conexión automática, establece `vuefire.emulators` en `false`.

## Pruebas en modo de producción %{#Production-mode-tests}%

Para probar de forma aislada una build de producción, establece `VUEFIRE_EMULATORS=true` antes de compilar y mantén los emuladores en ejecución durante toda la prueba. Por ejemplo, en una shell POSIX con Firebase CLI instalada:

```sh
firebase emulators:exec --project demo-vuefire --only firestore \
  "VUEFIRE_EMULATORS=true npm run build"
```

Este comando detiene el emulador después de la build. Para probar el servidor en ejecución, ejecuta juntos tu build y tu script de pruebas dentro de `emulators:exec`. Solo el string exacto `true` activa esta opción. Un `emulators: false` explícito tiene prioridad. Vuelve a compilar sin la variable antes de desplegar.

Consulta las [variables de entorno](./environment-variables.md#Debugging-utilities) para cambiar los puertos y [App Check](./app-check.md#Debug-Tokens) para el desarrollo local.
