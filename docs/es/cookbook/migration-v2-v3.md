---
description: Migra las vinculaciones de VueFire 2 a VueFire 3 y actualiza tus componentes de Vue existentes para el SDK modular de Firebase.
---

# Actualizar a VueFire v3

VueFire v2 y VueFire v3 tienen mucho en común, pero entre ambas versiones llegó una gran mejora al ecosistema de Vue.js: la Composition API. Además, el propio SDK de Firebase ha evolucionado mucho. VueFire v3 se basa en la Composition API para ofrecer una forma idiomática de usar Firebase con Vue.js que funciona con **Vue 2 y con Vue 3**. Esto significa que, si sigues en Vue 2, siempre que **uses Vue 2.7** puedes actualizar a VueFire v3 y usar la Composition API o la Options API. También se apoya en el nuevo SDK de Firebase v9, que ofrece una API modular que reduce mucho el tamaño final de tu aplicación.

Por tanto, estos son los requisitos para actualizar a VueFire v3:

- Usar Vue 2.7 o superior
- Usar el SDK de Firebase v9 o superior

## Recomendaciones generales %{#General-recommendations}%

VueFire 3 introduce una Composition API más flexible y potente que la Options API. Aun así, mantiene la Options API existente lo más parecida posible a la de la v2. Internamente, está implementada como un wrapper sobre la Composition API.

Los términos que empezaban por _rtdb_ ahora llevan el prefijo _database_ para coincidir con el SDK de Firebase. Por ejemplo, `rtdbBindAsArray` ahora es `databaseBindAsArray`. Los que empiezan por _rtdb_ siguen disponibles, pero están marcados como obsoletos.

## Elementos obsoletos %{#Deprecations}%

`firestorePlugin` y `rtdbPlugin` ahora están obsoletos en favor de los _módulos_. Siguen disponibles, pero se eliminarán en la próxima versión mayor. En su lugar, debes usar `VueFire`, `VueFireFirestoreOptionsAPI` y `VueFireDatabaseOptionsAPI`:

```ts
 const app = createApp({})

 // para firestore
app.use(firestorePlugin, options) // [!code --]
app.use(VueFire, { modules: [VueFireFirestoreOptionsAPI(options)] }) // [!code ++]

 // para database
app.use(rtdbPlugin, options) // [!code --]
app.use(VueFire, { modules: [VueFireDatabaseOptionsAPI(options)] }) // [!code ++]
```

## Cambios incompatibles %{#Breaking-changes}%

### Eliminación de la opción `serialize` para Firestore %{#Removal-of-serialize-option-for-Firestore}%

Firestore ofrece un equivalente nativo de la opción `serialize`: el [Firestore Data Converter](https://firebase.google.com/docs/firestore/query-data/get-data#custom_objects). Puedes usarlo para convertir tus datos en una instancia de clase. Es la forma recomendada de usar Firestore con VueFire **y de que sea type-safe**.

VueFire admite una **opción global `converter`** equivalente a la antigua opción global `serialize`. Ten en cuenta que, igual que su predecesora `serialize`, VueFire usa un converter predeterminado que añade la propiedad `id` a tus datos; puedes importarlo para usarlo:

```ts
import { firestorePlugin } from 'vuefire'
import { createApp } from 'vue'

const app = createApp(App)
app.use(firestorePlugin, {
  converter: {
    toFirestore() {
      // ...
    },
    fromFirestore() {
      // ...
    }
  }
})
```

Si lo usabas de forma local al llamar a `$bind()`, ahora debes usar el método `.withConverter()` en tu fuente de datos:

```ts
const usersRef = collection(db, 'users').withConverter({
  // puedes usar directamente el converter predeterminado
  toFirestore: firestoreDefaultConverter.toFirestore,
  fromFirestore: (snapshot, options) => {
    // o reutilizarlo y ampliarlo
    const data = firestoreDefaultConverter.fromFirestore(snapshot, options)
    return new User(data)
  }
})
```

Ten en cuenta que incluso puedes **reutilizar** el converter predeterminado para ampliarlo:

```ts
import { firestoreDefaultConverter } from 'vuefire'

const usersRef = collection(db, 'users').withConverter({
  // puedes usar directamente el converter predeterminado
  toFirestore: firestoreDefaultConverter.toFirestore,
  fromFirestore: (snapshot, options) => {
    // o reutilizarlo y ampliarlo
    const data = firestoreDefaultConverter.fromFirestore(snapshot, options)
    return new User(data)
  }
})
```

### Cambio de nombre de `$bind` a `$firestoreBind` %{#Rename-bind-to-firestoreBind}%

El método `$bind` ahora se llama `$firestoreBind` para evitar conflictos con otras bibliotecas. Del mismo modo, `$unbind` ahora se llama `$firestoreUnbind`.

### Cambio de nombre de `$rtdbBind` a `$databaseBind` %{#Rename-rtdbBind-to-databaseBind}%

El método `$rtdbBind` ahora se llama `$databaseBind` para tener una nomenclatura coherente y alineada con el SDK de Firebase. Del mismo modo, `$rtdbUnbind` ahora se llama `$databaseUnbind`.

Ten en cuenta que, por motivos de compatibilidad, los métodos `$rtdbBind` y `$rtdbUnbind` siguen disponibles, pero están marcados como obsoletos.

### Cambios en los valores predeterminados de `reset` y `wait` %{#Default-changes-to-reset-and-wait}%

El valor predeterminado de `reset` ahora es `false` y el de `wait` ahora es `true`. Debe verse como una mejora, ya que facilita cargar nuevos _documentos_ o _colecciones_ sin afectar a la vista mientras los datos se obtienen de Firebase por primera vez. Si quieres el comportamiento anterior, puedes imponer estos ajustes de forma global:

```ts
app.use(VueFire, {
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
