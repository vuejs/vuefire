---
description: Migra las vinculaciones de VueFire 2 a VueFire 3 y actualiza tus componentes de Vue existentes para el SDK modular de Firebase.
---

# Actualizar a VueFire v3 %{#Upgrading-to-VueFire-v3}%

VueFire 3 usa el SDK modular de Firebase. En Vue 2.7, instala [`vue-demi` como dependencia directa](../guide/getting-started.md#Vue-2) y registra VueFire en la aplicación. Usa las vinculaciones en un componente hijo para que reciba la aplicación de Firebase mediante inyección.

```ts
import { createApp, h } from 'vue-demi'
import { VueFire } from 'vuefire'
import App from './App.vue'
import { firebaseApp } from './firebase'

const app = createApp({ render: () => h(App) })
VueFire(app, { firebaseApp })
app.mount('#app')
```

<!-- stable -->
Con VueFire 3.3.0, los ejemplos de la Options API requieren Vue 3.3 o posterior. En Vue 2.7 o Vue 3.2, usa la [Composition API](../guide/getting-started.md#Composition-API) para vincular datos.
<!-- end -->

<!-- next -->
**VueFire 3.4 (sin publicar)**

Los ejemplos de configuración de la Options API usan Vue 3. Para [Vue 2.7](../guide/getting-started.md#Vue-2), importa `createApp` de `vue-demi` y pasa los módulos de base de datos a `VueFire(app, options)`.
<!-- end -->

Por tanto, estos son los requisitos para actualizar a VueFire v3:

- Vue 2.7 o Vue 3.2+
- Usar el SDK de Firebase v9 o superior

## Recomendaciones generales %{#General-recommendations}%

VueFire 3 introduce una Composition API más flexible y potente que la Options API. Aun así, mantiene la Options API existente lo más parecida posible a la de la v2. Internamente, está implementada como un wrapper sobre la Composition API.

Al migrar a VueFire 3, sustituye `$rtdbBind()` y `$rtdbUnbind()` por `$databaseBind()` y `$databaseUnbind()`.

## Elementos obsoletos %{#Deprecations}%

`firestorePlugin` y `rtdbPlugin` ahora están obsoletos en favor de los _módulos_. Siguen disponibles, pero se eliminarán en la próxima versión mayor. En su lugar, debes usar `VueFire`, `VueFireFirestoreOptionsAPI` y `VueFireDatabaseOptionsAPI`:

```ts
import { createApp } from 'vue'
import {
  VueFire,
  VueFireFirestoreOptionsAPI,
  VueFireDatabaseOptionsAPI,
} from 'vuefire'
import { firebaseApp } from './firebase'

const app = createApp({})
app.use(VueFire, {
  firebaseApp,
  modules: [
    VueFireFirestoreOptionsAPI(),
    VueFireDatabaseOptionsAPI(),
  ],
})
```

## Cambios incompatibles %{#Breaking-changes}%

### Eliminación de la opción `serialize` para Firestore %{#Removal-of-serialize-option-for-Firestore}%

Firestore ofrece un equivalente nativo de la opción `serialize`: el [Firestore Data Converter](https://firebase.google.com/docs/firestore/query-data/get-data#custom_objects). Puedes usarlo para convertir tus datos en una instancia de clase. Es la forma recomendada de usar Firestore con VueFire **y de que sea type-safe**.

Para las vinculaciones de la **Options API**, sustituye `serialize` por la opción `converter` de `VueFireFirestoreOptionsAPI()`. Para configurar un valor predeterminado tanto para la Composition API como para la Options API, usa [`globalFirestoreOptions.converter`](../guide/global-options.md).

```ts
import { createApp } from 'vue'
import {
  VueFire,
  VueFireFirestoreOptionsAPI,
  firestoreDefaultConverter,
} from 'vuefire'
import { firebaseApp } from './firebase'

const app = createApp({})
app.use(VueFire, {
  firebaseApp,
  modules: [
    VueFireFirestoreOptionsAPI({
      converter: {
        toFirestore: firestoreDefaultConverter.toFirestore,
        fromFirestore(snapshot, options) {
          const data = firestoreDefaultConverter.fromFirestore(snapshot, options)
          if (data) data.label = data.text ?? snapshot.id
          return data
        },
      },
    }),
  ],
})
```

Igual que su predecesora `serialize`, el converter predeterminado añade la propiedad `id` a tus datos. Un converter personalizado lo reemplaza, así que importa `firestoreDefaultConverter` y reutilízalo para conservar el `id`.

Si lo usabas de forma local al llamar a `$bind()`, ahora debes usar el método `.withConverter()` en tu fuente de datos. Puedes reutilizar el converter predeterminado y ampliarlo:

```ts
import { collection, type FirestoreDataConverter } from 'firebase/firestore'
import { firestoreDefaultConverter } from 'vuefire'

class User {
  readonly id!: string
  name: string

  constructor(id: string, name: string) {
    Object.defineProperty(this, 'id', { value: id, enumerable: false })
    this.name = name
  }
}

const userConverter: FirestoreDataConverter<User> = {
  toFirestore: ({ id, ...fields }) => fields,
  fromFirestore(snapshot, options) {
    const data = firestoreDefaultConverter.fromFirestore(snapshot, options)
    return new User(snapshot.id, data?.name ?? '')
  },
}

const usersRef = collection(db, 'users').withConverter(userConverter)
```

### Cambio de nombre de `$bind` a `$firestoreBind` %{#Rename-bind-to-firestoreBind}%

El método `$bind` ahora se llama `$firestoreBind` para evitar conflictos con otras bibliotecas. Del mismo modo, `$unbind` ahora se llama `$firestoreUnbind`.

### Cambio de nombre de `$rtdbBind` a `$databaseBind` %{#Rename-rtdbBind-to-databaseBind}%

El método `$rtdbBind` ahora se llama `$databaseBind` para tener una nomenclatura coherente y alineada con el SDK de Firebase. Del mismo modo, `$rtdbUnbind` ahora se llama `$databaseUnbind`.

### Cambios en los valores predeterminados de `reset` y `wait` %{#Default-changes-to-reset-and-wait}%

El valor predeterminado de `reset` ahora es `false` y el de `wait` ahora es `true`. Debe verse como una mejora, ya que facilita cargar nuevos _documentos_ o _colecciones_ sin afectar a la vista mientras los datos se obtienen de Firebase por primera vez. Si quieres el comportamiento anterior, puedes imponer estos ajustes de forma global:

```ts
app.use(VueFire, {
  firebaseApp,
  modules: [
    VueFireFirestoreOptionsAPI({
      // mismo comportamiento que vuefire v2
      reset: true,
      wait: false,
    }),
    VueFireDatabaseOptionsAPI({
      // mismo comportamiento que vuefire v2
      reset: true,
      wait: false,
    }),
  ]
})
```

## Vuexfire %{#Vuexfire}%

::: tip Consejo
Si usas [Pinia](https://pinia.vuejs.org/), consulta en su lugar la [guía de Pinia](./subscriptions-external.md#Pinia).
:::

A partir de VueFire 3, Vuexfire no tiene un sustituto exacto. Esto se debe a que Pinia se ha convertido en la nueva solución de store de facto para Vue.

Encontrarás una guía sobre cómo usar VueFire con Vuex [aquí](./vuex.md).
