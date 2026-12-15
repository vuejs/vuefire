---
description: Define las opciones predeterminadas de las vinculaciones de Firestore y Realtime Database para la Composition API y la Options API de Vue.
---

# Opciones globales de Firestore y Database %{#Firestore-and-Database-global-Options}%

Define los valores predeterminados antes de crear las vinculaciones. Afectan tanto a la Composition API como a la Options API. Cambia las opciones de una vinculación concreta cuando solo un componente necesite un comportamiento distinto. En apps con SSR, mantén los valores predeterminados compartidos independientes del usuario actual.

## `serialize`/`converter` personalizados %{#Custom-serialize-converter}%

Por defecto, VueFire añade el ID del documento o la clave de la base de datos como propiedad `id` no enumerable. El operador de propagación omite esta nueva propiedad. Si el objeto almacenado ya tiene un `id` enumerable, VueFire sustituye su valor y la propagación lo conserva. Para valores primitivos de Realtime Database se conservan ambos campos de `{ $value, id }`. Elige explícitamente qué campos volver a escribir.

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

Para acceder a los metadatos de la instantánea en el cliente, añade un campo no enumerable en el convertidor de Firestore. El operador de propagación omitirá ese campo y el convertidor predeterminado no cambiará.

Si tus documentos ya usan `$meta`, elige otro nombre para los metadatos. Este ejemplo conserva el campo existente.

```js
import { collection } from 'firebase/firestore'
import { firestoreDefaultConverter, useCollection, useFirestore } from 'vuefire'

const converter = {
  toFirestore: firestoreDefaultConverter.toFirestore,
  fromFirestore(snapshot, options) {
    const data = firestoreDefaultConverter.fromFirestore(snapshot, options)
    if (data && !Object.prototype.hasOwnProperty.call(data, '$meta')) {
      Object.defineProperty(data, '$meta', {
        value: snapshot.metadata,
        configurable: true,
        enumerable: false,
      })
    }
    return data
  },
}

const source = collection(useFirestore(), 'todos').withConverter(converter)
const todos = useCollection(source)
```

El listener de la colección omite los cambios que solo afectan a los metadatos. Cuando el servidor confirma una escritura local, `$meta.hasPendingWrites` puede seguir en `true` hasta que vuelvan a cambiar los datos del documento.
