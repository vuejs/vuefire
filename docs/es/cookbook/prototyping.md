---
description: Ejecuta los emuladores de Firestore y Realtime Database con un proyecto de demostración y conecta una app de Vue 3 que usa Vite.
---

# Usar los emuladores de Firebase con Vue %{#Use-Firebase-emulators-with-Vue}%

Ejecuta Firestore y Realtime Database en local con un proyecto de demostración. Esta receta usa Vue 3 y Vite. En Nuxt, sigue la [detección automática de emuladores](/es/nuxt/emulators.md).

## Iniciar un proyecto local %{#Start-a-local-project}%

Instala [Firebase CLI y los requisitos previos de los emuladores](https://firebase.google.com/docs/emulator-suite/install_and_configure). En un directorio de prueba, ejecuta `firebase init emulators` y selecciona Firestore, Realtime Database y la Emulator UI. Configura reglas de prueba que permitan a tu usuario de prueba acceder a las rutas que vayas a usar. Usa el mismo ID de proyecto de demostración en la CLI y en tu app de Vue.

```sh
firebase emulators:start --project demo-vuefire --only firestore,database
```

## Conectar el SDK %{#Connect-the-SDK}%

Usa este archivo en lugar del `src/firebase.js` de [Primeros pasos](/es/guide/getting-started.md#Setup). Solo apunta al proyecto de demostración. Haz coincidir los puertos con los que muestra la CLI. Conecta cada emulador una sola vez, antes de la primera operación con la base de datos.

```js
import { initializeApp } from 'firebase/app'
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore'
import { connectDatabaseEmulator, getDatabase } from 'firebase/database'

export const firebaseApp = initializeApp({
  projectId: 'demo-vuefire',
  databaseURL: 'https://demo-vuefire-default-rtdb.firebaseio.com',
})

connectFirestoreEmulator(getFirestore(firebaseApp), '127.0.0.1', 8080)
connectDatabaseEmulator(getDatabase(firebaseApp), '127.0.0.1', 9000)
```

Cuando integres esta receta en una app existente, mantén las conexiones a los emuladores en un punto de entrada exclusivo de desarrollo. Nunca despliegues las reglas de prueba locales en tu proyecto de producción.

## Comprobar la conexión %{#Check-the-connection}%

Inicia Vue en un segundo terminal con `npm run dev`. Abre el [ejemplo de escritura](/es/guide/writing-data.md) en dos pestañas. Añade una tarea en una pestaña y observa cómo aparece en la otra. Confirma en la Emulator UI que el registro está en la base de datos esperada. Si el navegador se ejecuta en otro dispositivo, su dirección de loopback apunta a ese dispositivo.
