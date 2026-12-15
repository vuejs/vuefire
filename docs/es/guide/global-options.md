---
description: Define las opciones predeterminadas de las vinculaciones de Firestore y Realtime Database para la Composition API y la Options API de Vue.
---

# Opciones globales de Firestore y Database %{#Firestore-and-Database-global-Options}%

Define los valores predeterminados antes de crear las vinculaciones. Afectan tanto a la Composition API como a la Options API. Cambia las opciones de una vinculación concreta cuando solo un componente necesite un comportamiento distinto. En apps con SSR, mantén los valores predeterminados compartidos independientes del usuario actual.

## `serialize`/`converter` personalizados %{#Custom-serialize-converter}%

Conserva el `id` original para que VueFire pueda identificar los registros. De forma predeterminada, los documentos de Firestore y los objetos de Realtime Database tienen un `id` no enumerable, así que al hacer spread del objeto se pierde. Para los valores primitivos de Realtime Database, el serializador devuelve `{ $value, id }` y un spread conserva ambas propiedades.

Los ejemplos siguientes añaden una etiqueta de visualización directamente al objeto devuelto para conservar su `id`.

<FirebaseExample>

```js
import { databaseDefaultSerializer, globalDatabaseOptions } from 'vuefire'

globalDatabaseOptions.serialize = (snapshot) => {
  const data = databaseDefaultSerializer(snapshot)
  if (data) data.label = data.text ?? snapshot.key
  return data
}
```

```js
import { firestoreDefaultConverter, globalFirestoreOptions } from 'vuefire'

globalFirestoreOptions.converter = {
  toFirestore: firestoreDefaultConverter.toFirestore,
  fromFirestore(snapshot, options) {
    const data = firestoreDefaultConverter.fromFirestore(snapshot, options)
    if (data) data.label = data.text ?? snapshot.id
    return data
  },
}
```

</FirebaseExample>

La etiqueta adicional sirve para mostrarla. Al [escribir cambios](./writing-data.md), envía solo los campos que quieras almacenar.
