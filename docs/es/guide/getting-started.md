---
description: Instala VueFire en una app de Vue, registra Firebase y muestra una lista de tareas en vivo desde Firestore o Realtime Database.
---

# Primeros pasos con Vue %{#Getting-Started-with-Vue}%

Esta guía conecta una app de Vue con Firebase y muestra una lista de tareas. **¿Usas Nuxt?** Sigue en su lugar la [guía de configuración de Nuxt](/es/nuxt/getting-started.md). El módulo de Nuxt registra VueFire por ti.

Para probar los ejemplos sin un proyecto real de Firebase, [inicia los emuladores locales](/es/cookbook/prototyping.md).

## Instalación %{#Installation}%

Instala VueFire y el SDK modular de Firebase para JS en tu proyecto de Vue. VueFire es compatible con Vue 2.7 y Vue 3.2+ con Firebase 9–13.

<!-- stable -->
::: code-group

```sh [pnpm]
pnpm i vuefire firebase
```

```sh [yarn]
yarn add vuefire firebase
```

```sh [npm]
npm i vuefire firebase
```

:::
<!-- end -->

<!-- next -->
Para probar **VueFire 3.4 (aún sin publicar)**, ejecuta estos comandos con Node.js 24 y pnpm en una copia local del [repositorio de VueFire](https://github.com/vuejs/vuefire).

```sh
pnpm install --frozen-lockfile
pnpm run build
pnpm pack
```

En tu proyecto de Vue, sustituye la ruta del ejemplo por la del archivo generado.

```sh
npm install firebase ./vuefire.tgz
```
<!-- end -->

## Uso %{#Usage}%

### Configuración %{#Setup}%

[Registra una app web en tu proyecto de Firebase](https://firebase.google.com/docs/web/setup#register-app). Copia su objeto de configuración de Firebase en `src/firebase.js` y sustituye los valores de ejemplo que aparecen a continuación.

```js
// src/firebase.js
import { initializeApp } from 'firebase/app'

export const firebaseApp = initializeApp({
  apiKey: '...',
  authDomain: '...',
  projectId: '...',
  appId: '...',
})
```

En Vue 3, registra VueFire antes de montar tu app. Si usas Vue 2.7, sigue en su lugar la [configuración para Vue 2](#Vue-2).

```js{3,4,7}
// src/main.js
import { createApp } from 'vue'
import { VueFire } from 'vuefire'
import { firebaseApp } from './firebase'
import App from './App.vue'

createApp(App).use(VueFire, { firebaseApp }).mount('#app')
```

Ya puedes llamar a `useFirestore()` o `useDatabase()` en tus componentes. Añade los módulos de [autenticación](./auth.md) o de [App Check](./app-check.md) solo si tu app los necesita.

#### Vue 2 %{#Vue-2}%

Instala `vue-demi` directamente porque la aplicación lo importa. Si tu gestor de paquetes omite los scripts de instalación, ejecuta después `npx vue-demi-switch 2.7`.

::: code-group

```sh [pnpm]
pnpm add vue-demi
```

```sh [yarn]
yarn add vue-demi
```

```sh [npm]
npm install vue-demi
```

:::

En Vue 2.7, usa `createApp()` de `vue-demi` y llama a `VueFire` directamente sobre la app que devuelve. En Vue 2, `app.use()` delega en el `Vue.use()` global y pierde el contexto de inyección de esa app concreta. Esto puede hacer que una app de Firebase con nombre recurra a la app predeterminada.

```ts{1,7-8}
import { createApp, h } from 'vue-demi'
import { VueFire } from 'vuefire'
import App from './App.vue'
import { firebaseApp } from './firebase'

// Vue 2 pone los valores provistos a disposición de los hijos de la raíz.
const app = createApp({ render: () => h(App) })
VueFire(app, { firebaseApp })
app.mount('#app')
```

### Composition API %{#Composition-API}%

#### Colecciones/listas %{#Collections-Lists}%

Elige entre [Cloud Firestore o Realtime Database](https://firebase.google.com/docs/database/rtdb-vs-firestore). VueFire es compatible con ambas. Usa los botones que hay encima del código para cambiar de ejemplo.

- **Firestore** <FirestoreLogo height="24" style="display: inline; fill: currentColor;" /> — [Crea una base de datos](https://firebase.google.com/docs/firestore/quickstart) y añade un documento a la colección `todos` con un campo de tipo string llamado `text` y el valor `Buy milk`.
- **Realtime Database** <RtdbLogo width="24" style="display: inline; fill: currentColor;" /> — [Crea una base de datos](https://firebase.google.com/docs/database/web/start), incluye su `databaseURL` en `src/firebase.js` y asigna `Buy milk` a `todos/first/text`.

Asegúrate de que tu app tenga permiso para leer `todos`. Sustituye el contenido de `src/App.vue` por el ejemplo correspondiente a tu base de datos.

<FirebaseExample>

```vue
<script setup>
import { ref as dbRef } from 'firebase/database'
import { useDatabase, useDatabaseList } from 'vuefire'

const db = useDatabase()
const { data: todos, pending, error } = useDatabaseList(dbRef(db, 'todos'))
</script>

<template>
  <p v-if="error">
    Could not load todos. Check your connection and database read permissions.
  </p>
  <p v-else-if="pending">Loading todos…</p>
  <p v-else-if="!todos.length">No todos yet.</p>
  <ul v-else>
    <li v-for="todo in todos" :key="todo.id">{{ todo.text }}</li>
  </ul>
</template>
```

<!--@include: ../../../README.md#firestore-todos-->

</FirebaseExample>

Ejecuta tu app. Deberías ver **Buy milk**. Cambia el texto a **Buy oat milk** en la consola de Firebase y observa cómo se actualiza la lista sin recargar la página.

Si la lista sigue vacía, [revisa la fuente de datos y los permisos](./troubleshooting.md). Después, [escribe una tarea](./writing-data.md) o [filtra la lista](./querying.md).

Ambos composables devuelven un ref de array de solo lectura. VueFire gestiona la suscripción y deja de escuchar cuando el componente se desmonta. Usa el SDK de Firebase para escribir datos.

- [Documentación de Firestore](https://firebase.google.com/docs/firestore/manage-data/add-data)
- [Documentación de Realtime Database](https://firebase.google.com/docs/database/web/read-and-write)

#### Documentos/objetos %{#Documents-Objects}%

Del mismo modo, puedes obtener un documento (Firestore) u objeto (Realtime Database) reactivo con el composable `useDocument()`/`useDatabaseObject()`:

<FirebaseExample>

```vue
<script setup>
import { useDatabase, useDatabaseObject } from 'vuefire'
import { ref as dbRef } from 'firebase/database'

const settings = useDatabaseObject(dbRef(useDatabase(), 'settings/some_id'))
</script>
```

```vue
<script setup>
import { useDocument, useFirestore } from 'vuefire'
import { doc } from 'firebase/firestore'

const settings = useDocument(doc(useFirestore(), 'settings', 'some_id'))
</script>
```

</FirebaseExample>

El ref `settings` se actualiza cuando cambia el documento o el objeto.

Si quieres modificar los datos, debes usar la API de Firebase (p. ej., `setDoc()`, `updateDoc()`, `set()`, etc.) para actualizarlos:

- [Documentación de Firestore](https://firebase.google.com/docs/firestore/manage-data/add-data)
- [Documentación de Realtime Database](https://firebase.google.com/docs/database/web/read-and-write)

### Options API %{#Options-API}%

<!-- stable -->
Con VueFire 3.3.0, los ejemplos de la Options API requieren Vue 3.3 o posterior. En Vue 2.7 o Vue 3.2, usa la [Composition API](#Composition-API) para vincular datos.
<!-- end -->

<!-- next -->
**VueFire 3.4 (sin publicar)**

Los ejemplos de configuración de la Options API usan Vue 3. Para [Vue 2.7](./getting-started.md#Vue-2), importa `createApp` de `vue-demi` y pasa los módulos de base de datos a `VueFire(app, options)`.
<!-- end -->

Si prefieres la [Options API](./options-api-realtime-data.md), añade el módulo de tu base de datos al registrar VueFire.

<FirebaseExample>

```js{2,9}
import { createApp } from 'vue'
import { VueFire, VueFireDatabaseOptionsAPI } from 'vuefire'
import { firebaseApp } from './firebase'
import App from './App.vue'

const app = createApp(App)
app.use(VueFire, {
  firebaseApp,
  modules: [VueFireDatabaseOptionsAPI()],
})
app.mount('#app')
```

```js{2,9}
import { createApp } from 'vue'
import { VueFire, VueFireFirestoreOptionsAPI } from 'vuefire'
import { firebaseApp } from './firebase'
import App from './App.vue'

const app = createApp(App)
app.use(VueFire, {
  firebaseApp,
  modules: [VueFireFirestoreOptionsAPI()],
})
app.mount('#app')
```

</FirebaseExample>

### ¿Qué API debería usar? %{#Which-API-should-I-use-}%

Recomendamos la Composition API para proyectos nuevos. Funciona bien con TypeScript y no necesita módulos adicionales de VueFire. Continúa con [Datos en tiempo real](./realtime-data.md) para aprender a vincular consultas y reaccionar a los cambios en la fuente de datos.
