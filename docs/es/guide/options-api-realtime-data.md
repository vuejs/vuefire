---
description: Declara vinculaciones de Firebase en componentes de Vue con la Options API, o vincula y desvincula una fuente desde un método.
---

# Datos en tiempo real con la Options API %{#Options-API-Realtime-Data}%

Con la Options API, declara una fuente fija en `firebase` o `firestore`, o vincúlala desde un método cuando la fuente cambie. Ambos enfoques mantienen sincronizados los datos del componente hasta que se desmonta. Usa el [SDK de Firebase para escribir cambios](./writing-data.md).

## Configuración %{#Setup}%

<!-- stable -->
Con VueFire 3.3.0, los ejemplos de la Options API requieren Vue 3.3 o posterior. En Vue 2.7 o Vue 3.2, usa la [Composition API](./getting-started.md#Composition-API) para vincular datos.
<!-- end -->

<!-- next -->
**VueFire 3.4 (sin publicar)**

Los ejemplos de configuración de la Options API usan Vue 3. Para [Vue 2.7](./getting-started.md#Vue-2), importa `createApp` de `vue-demi` y pasa los módulos de base de datos a `VueFire(app, options)`.
<!-- end -->

Añade al [plugin de Vue](./getting-started.md#Setup) el módulo de cada base de datos que uses. Este ejemplo de Vue 3 activa ambos.

```js
import { createApp } from 'vue'
import { VueFire, VueFireDatabaseOptionsAPI, VueFireFirestoreOptionsAPI } from 'vuefire'
import { firebaseApp } from './firebase'
import App from './App.vue'

const app = createApp(App)
app.use(VueFire, {
  firebaseApp,
  modules: [VueFireDatabaseOptionsAPI(), VueFireFirestoreOptionsAPI()],
})
app.mount('#app')
```

Las opciones que pases a estos módulos se aplican a las vinculaciones de la Options API. Consulta las [opciones globales](./global-options.md) para ver los valores predeterminados compartidos con la Composition API.

## Vinculación declarativa %{#Declarative-binding}%

Declara una propiedad correspondiente en `data()`. Inicializa las listas como arrays vacíos y los registros únicos como `null`.

<FirebaseExample>

```vue
<script>
import { getDatabase, ref as dbRef } from 'firebase/database'
import { firebaseApp } from './firebase'

export default {
  data: () => ({ todos: [] }),
  firebase: {
    todos: dbRef(getDatabase(firebaseApp), 'todos'),
  },
}
</script>

<template>
  <p>{{ todos.length }} todos</p>
</template>
```

```vue
<script>
import { collection, getFirestore } from 'firebase/firestore'
import { firebaseApp } from './firebase'

export default {
  data: () => ({ todos: [] }),
  firestore: {
    todos: collection(getFirestore(firebaseApp), 'todos'),
  },
}
</script>

<template>
  <p>{{ todos.length }} todos</p>
</template>
```

</FirebaseExample>

## Vinculación programática %{#Programmatic-binding}%

Si el ID cambia, observa una prop y vincula la nueva fuente. Los métodos de vinculación devuelven una promesa para la lectura inicial. Volver a vincular la misma propiedad elimina la suscripción anterior.

<FirebaseExample>

```js
import { getDatabase, ref as dbRef } from 'firebase/database'
import { firebaseApp } from './firebase'

export default {
  props: { id: { type: String, required: true } },
  data: () => ({ todo: null }),
  watch: {
    id: {
      immediate: true,
      handler(id) {
        const source = dbRef(getDatabase(firebaseApp), 'todos/' + id)
        return this.$databaseBind('todo', source)
      },
    },
  },
}
```

```js
import { doc, getFirestore } from 'firebase/firestore'
import { firebaseApp } from './firebase'

export default {
  props: { id: { type: String, required: true } },
  data: () => ({ todo: null }),
  watch: {
    id: {
      immediate: true,
      handler(id) {
        const source = doc(getFirestore(firebaseApp), 'todos', id)
        return this.$firestoreBind('todo', source)
      },
    },
  },
}
```

</FirebaseExample>

## Desvincular / cancelar la suscripción a los cambios %{#Unbinding-Unsubscribing-to-changes}%

Aunque VueFire desvincula automáticamente cualquier referencia vinculada en un componente cuando hace falta, puede que quieras hacerlo tú mismo para dejar de mostrar las actualizaciones de un documento o una colección, o porque el usuario ha cerrado sesión y ya no tiene permisos.

<FirebaseExample>

```js
// cancela la suscripción a las actualizaciones de Database
this.$databaseUnbind('user')
this.$databaseUnbind('documents')
```

```js
// cancela la suscripción a las actualizaciones de Firestore
this.$firestoreUnbind('user')
this.$firestoreUnbind('documents')
```

</FirebaseExample>

Cada llamada es una alternativa. Vuelve a vincular la propiedad antes de probar otra llamada, ya que la primera elimina la vinculación.

De forma predeterminada, VueFire **no restablece** una propiedad vinculada, pero puedes personalizar este comportamiento pasando un segundo argumento a `$databaseUnbind()` o `$firestoreUnbind()`:

<FirebaseExample>

```js
// comportamiento predeterminado: deja la propiedad sin cambios tras desvincularla
this.$databaseUnbind('user')
// equivale a
this.$databaseUnbind('user', false)
// Después, this.user conservará su valor, p. ej., { name: 'Eduardo' }

// si pasas `true` como segundo parámetro, la propiedad se restablece a un valor estándar
// para las referencias vinculadas como primitivos u objetos, este valor estándar es `null`
this.$databaseUnbind('user', true)
// Después, this.user === null.

// para las referencias vinculadas como arrays, este valor estándar es un array vacío
this.$databaseUnbind('documents', true)
// this.documents === []

// puedes indicar el valor al que restablecer la propiedad usando una función en lugar de `true`
this.$databaseUnbind('user', () => ({ name: 'unregistered' }))
// this.user === { name: 'unregistered' }

```

```js
// De forma predeterminada, la propiedad conserva su valor actual.
this.$firestoreUnbind('user')
this.$firestoreUnbind('user', false)
// this.user === { name: 'Eduardo' }

// Pasa true para restablecer un documento a null.
this.$firestoreUnbind('user', true)
// this.user === null

// usando la sintaxis de función para personalizar el valor
this.$firestoreUnbind('user', () => ({ name: 'unregistered' }))
// this.user === { name: 'unregistered' }

// Pasa true para restablecer una colección a un array vacío.
this.$firestoreUnbind('documents', true)
// this.documents === []
```

</FirebaseExample>

También puedes personalizar este comportamiento en el momento de la _vinculación_ con la opción `reset`:

<FirebaseExample>

```js
// usando un valor booleano para reset
await this.$databaseBind('user', userRef)
this.$databaseBind('user', otherUserRef, { reset: true })
// antes de que el usuario se haya obtenido por primera vez, tendrás
// this.user === null
```

```js
// usando un valor booleano para reset
await this.$firestoreBind('user', userRef)
this.$firestoreBind('user', otherUserRef, { reset: true })
// antes de que el usuario se haya obtenido por primera vez, tendrás
// this.user === null
```

</FirebaseExample>

También puedes cambiar este comportamiento de forma global al añadir el módulo de la Options API:

<FirebaseExample>

```ts
VueFireDatabaseOptionsAPI({
  reset: true,
})
```

```ts
VueFireFirestoreOptionsAPI({
  reset: true,
})
```

</FirebaseExample>
