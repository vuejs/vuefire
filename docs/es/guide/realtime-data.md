---
description: Vincula documentos y colecciones de Firestore o rutas de Realtime Database a refs de Vue, cambia de fuente y detén los listeners.
---

# Datos en tiempo real %{#Realtime-Data}%

VueFire vincula una fuente de Firebase a un ref de Vue. Llama al composable durante el setup del componente, usa el ref en tu plantilla y deja que VueFire gestione el listener. [Si usas Nuxt, puedes aprovechar las importaciones automáticas](/es/nuxt/realtime-data.md). Para las opciones de componente, consulta la [Options API](./options-api-realtime-data.md).

| Fuente | Lista | Registro único |
| --- | --- | --- |
| Firestore | `useCollection()` | `useDocument()` |
| Realtime Database | `useDatabaseList()` | `useDatabaseObject()` |

## Datos en tiempo real declarativos %{#Declarative-realtime-data}%

Empieza con [la configuración de Vue](./getting-started.md). Estos ejemplos usan la misma lista `todos`. Cambia de base de datos con los iconos que hay encima del código. Los fragmentos siguientes suponen que tienes en el ámbito el `db` y las importaciones del SDK correspondientes.

<FirebaseExample>

```vue
<script setup>
import { ref as dbRef } from 'firebase/database'
import { useDatabase, useDatabaseList, useDatabaseObject } from 'vuefire'

const db = useDatabase()
const todos = useDatabaseList(dbRef(db, 'todos'))
const first = useDatabaseObject(dbRef(db, 'todos/first'))
</script>

<template>
  <p>{{ todos.length }} todos</p>
  <p v-if="first">{{ first.text }}</p>
</template>
```

```vue
<script setup>
import { collection, doc } from 'firebase/firestore'
import { useCollection, useDocument, useFirestore } from 'vuefire'

const db = useFirestore()
const todos = useCollection(collection(db, 'todos'))
const first = useDocument(doc(db, 'todos', 'first'))
</script>

<template>
  <p>{{ todos.length }} todos</p>
  <p v-if="first">{{ first.text }}</p>
</template>
```

</FirebaseExample>

Aquí `first` es una clave o un ID de documento literal, independiente del orden de la lista. Trata los datos devueltos como de solo lectura. Usa [consultas](./querying.md) para ordenar o filtrar datos y las [escrituras de Firebase](./writing-data.md) para guardar cambios.

### Elegir una base de datos de Firestore %{#Choose-a-Firestore-database}%

`useFirestore()` devuelve la base de datos `(default)` de la aplicación de Firebase configurada en VueFire. Si pasas una cadena, eliges la aplicación. Por ejemplo, `useFirestore('shop')` devuelve la base de datos predeterminada de la aplicación `shop`.

<!-- next -->
En `main` (aún sin publicar, previsto para VueFire 3.5), puedes usar `databaseId` para elegir una base de datos por su nombre.

Para usar bases de datos con nombre, instala `firebase@9.23.0` o posterior. Si usas el emulador de Firestore, llama a `connectFirestoreEmulator()` en cada instancia de base de datos antes de leer o escribir datos.

VueFire hidrata las bases de datos con nombre por separado. En una misma solicitud SSR, las bases de datos predeterminadas de distintas aplicaciones de Firebase comparten `state.f`. Si dos aplicaciones leen la misma ruta, asigna un `ssrKey` distinto a cada enlace para que reciba el valor correcto durante la hidratación. Usa las mismas claves en el servidor y en el navegador.

Si conviertes los resultados de `usePendingPromises()` en un `Map`, usa claves distintas incluso para las bases de datos con nombre. De lo contrario, ambas colecciones del ejemplo usan la clave `todos` y la segunda entrada sobrescribe la primera.

```js
const db = useFirestore()
const archive = useFirestore({ databaseId: 'archive' })
const todos = useCollection(collection(db, 'todos'), {
  ssrKey: 'todos:current',
})
const archivedTodos = useCollection(collection(archive, 'todos'), {
  ssrKey: 'todos:archive',
})
```

Si ya has inicializado una aplicación de Firebase llamada `shop`, usa `useFirestore({ appName: 'shop', databaseId: 'archive' })` para acceder a su base de datos `archive`.

Si usas SSR, despliega juntos el código del servidor y el del navegador. Cuando una página usa una base de datos con nombre, los clientes de versiones anteriores de VueFire vuelven a cargar los datos de Firestore, incluidos los de la base de datos predeterminada.

Si implementas SSR manualmente, puedes filtrar la base de datos predeterminada con `Object.keys(state.f)` antes de serializar el estado. Si aún hay clientes antiguos que pueden cargar la página, pasa `state.databases ? { ...state, f: {} } : state` a `devalue` después de filtrar. Así, la caché de esos clientes queda vacía. El módulo de Nuxt en `main` se encarga de este paso.
<!-- end -->

<!-- next -->
### Buscar documentos por su ID %{#Look-up-documents-by-ID}%

En `main` (aún sin publicar, previsto para VueFire 3.5), `useCollectionMap()` vincula una colección o consulta de Firestore como un objeto cuyas claves son los ID de los documentos. Úsalo cuando tu código busque documentos por su ID.

```vue
<script setup>
import { collection } from 'firebase/firestore'
import { useCollectionMap, useFirestore } from 'vuefire'

const todos = useCollectionMap(collection(useFirestore(), 'todos'))
</script>

<template>
  <p v-if="todos.first">{{ todos.first.text }}</p>
  <ul>
    <li v-for="(todo, id) in todos" :key="id">{{ todo.text }}</li>
  </ul>
</template>
```

Acepta las mismas opciones que `useCollection()` y ofrece las mismas propiedades `pending`, `error`, `promise` y `stop`; en este caso, `promise` devuelve el objeto. VueFire crea un objeto nuevo cuando se añaden, cambian o eliminan documentos. Si el converter de la colección lanza una excepción, la vinculación establece `error` y deja de actualizarse.

Un ID que no existe devuelve `undefined`, así que comprueba que el documento existe antes de leer sus campos. El objeto no tiene prototipo. Un ID como `constructor` nunca encuentra un miembro integrado, y métodos como `todos.hasOwnProperty()` no existen. Usa `id in todos` para saber si hay un documento.

JavaScript enumera primero las claves que son índices de array, como `42`, en orden numérico. Los demás ID, incluido `01`, siguen el orden de la consulta. Usa `useCollection()` cuando el orden importe.

Una consulta de grupo de colecciones puede devolver varios documentos con el mismo ID. El objeto solo conserva el último según el orden de la consulta, y VueFire lo advierte durante el desarrollo. Usa `useCollection()` para conservarlos todos.

Con SSR, asigna un `ssrKey` a las consultas, igual que con `useCollection()`. Los dos composables pueden vincular la misma fuente en una página. En los resultados de `usePendingPromises()`, las claves de estos objetos terminan en `//map`. Para evitar colisiones, no termines los valores personalizados de `ssrKey` en `//map`. Si indicas un `target`, usa `shallowRef()` para que Vue conserve los ID como `__v_raw`.
<!-- end -->

### Cambiar de suscripción %{#Switch-subscriptions}%

Pasa un getter, un ref computado o un `shallowRef` cuando la fuente pueda cambiar. Devuelve `null` mientras no haya ninguna fuente disponible. Por ejemplo, [activa la autenticación](./auth.md) y escucha los contactos del usuario que ha iniciado sesión.

<FirebaseExample>

```js
import { useCurrentUser } from 'vuefire'

const user = useCurrentUser()
const contacts = useDatabaseList(
  () =>
    user.value ? dbRef(db, 'users/' + user.value.uid + '/contacts') : null,
  // borra los contactos del usuario anterior cuando cambia la fuente
  { reset: true }
)
```

```js
import { useCurrentUser } from 'vuefire'

const user = useCurrentUser()
const contacts = useCollection(
  () =>
    user.value ? collection(db, 'users', user.value.uid, 'contacts') : null,
  // borra los contactos del usuario anterior cuando cambia la fuente
  { reset: true }
)
```

</FirebaseExample>

Cuando cambia el usuario, VueFire detiene el listener anterior. De forma predeterminada, los datos conservan su último valor hasta que se carga la nueva fuente, incluso cuando la fuente pasa a ser `null`. La opción `reset: true` los borra de inmediato, de modo que los datos del usuario anterior no se quedan en pantalla tras cerrar sesión. Protege los registros subyacentes con las Firebase Security Rules.

### Estado de la suscripción %{#Subscription-state}%

Desestructura la vinculación para acceder al estado de carga inicial, a los errores y a la promesa de la lectura actual.

```js
const { data: todos, pending, error, promise } = useCollection(
  collection(db, 'todos')
)
```

Usa `pending` y `error` en la plantilla antes de mostrar una lista vacía. En JavaScript, espera a `promise.value` con `await` para obtener el resultado actual. Estas propiedades adicionales no son enumerables, así que desestructúralas por su nombre. Un spread como `{ ...todos }` las omitirá.

**A partir de VueFire 3.4**, si Firestore devuelve `permission-denied` o `unauthenticated` y vuelves a vincular el mismo documento o la misma consulta en la misma instancia de Firestore, VueFire espera en el cliente la confirmación del servidor antes de mostrar los datos. Sin conexión, esa suscripción queda pendiente y una lectura con `once: true` falla. Las demás fuentes pueden seguir usando la caché. VueFire recuerda la denegación solo en memoria y conserva la caché de Firestore. VueFire compara las rutas de los documentos y utiliza `queryEqual()` para las consultas, sin tener en cuenta los convertidores de datos.

Esta protección se aplica a las vinculaciones directas cuando VueFire recibe el error. No cubre las referencias resueltas dentro de otro documento ni los valores que conserva tu aplicación. Usa `reset: true` para borrar el valor anterior al cambiar de fuente.

### Obtener los datos una sola vez %{#Fetching-data-once}%

Para obtener los datos _una sola vez_, pasa la opción [`once`](/api/vuefire/interfaces/UseDocumentOptions.html#once), que destruirá automáticamente la suscripción en cuanto el documento o la colección se hayan obtenido por completo:

<FirebaseExample>

```ts{5,8}
import { useDatabaseList, useDatabaseObject } from 'vuefire'
import { ref as dbRef } from 'firebase/database'

const todos = useDatabaseList(dbRef(db, 'todos'), {
  once: true,
})
const someTodo = useDatabaseObject(dbRef(db, 'todos/someId'), {
  once: true,
})
```

```ts{5,8}
import { useCollection, useDocument } from 'vuefire'
import { collection, doc } from 'firebase/firestore'

const todos = useCollection(collection(db, 'todos'), {
  once: true,
})
const someTodo = useDocument(doc(collection(db, 'todos'), 'someId'), {
  once: true,
})
```

</FirebaseExample>

## Subcolecciones (solo Firestore) %{#Subcollections-Firestore-only-}%

Al leer un documento no se leen sus subcolecciones. Para mostrar todos los tickets con sus comentarios, vincula `tickets` en el componente padre y da a cada ticket un componente hijo que vincule su propia subcolección `comments`.

```vue
<!-- TicketList.vue -->
<script setup>
import { collection } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'
import TicketComments from './TicketComments.vue'

const db = useFirestore()
const tickets = useCollection(collection(db, 'tickets'))
</script>

<template>
  <ul>
    <li v-for="ticket in tickets" :key="ticket.id">
      {{ ticket.title }}
      <TicketComments :ticket-id="ticket.id" />
    </li>
  </ul>
</template>
```

```vue
<!-- TicketComments.vue -->
<script setup>
import { collection } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

const props = defineProps({ ticketId: { type: String, required: true } })

const db = useFirestore()
const comments = useCollection(() =>
  collection(db, 'tickets', props.ticketId, 'comments')
)
</script>

<template>
  <ul>
    <li v-for="comment in comments" :key="comment.id">{{ comment.text }}</li>
  </ul>
</template>
```

Cada componente hijo abre su propio listener y lo detiene cuando se desmonta. Si hay muchos tickets, renderiza `TicketComments` solo donde los comentarios estén visibles, por ejemplo detrás de un `v-if`.

Con [SSR](./ssr.md) manual, conserva el `id` no enumerable al serializar y restaurar los datos. `TicketComments` necesita `ticket.id` durante la hidratación. `nuxt-vuefire` lo conserva automáticamente.

Si necesitas todos los comentarios a la vez, una [consulta de grupo de colecciones](https://firebase.google.com/docs/firestore/query-data/queries#collection-group-query) lee todas las colecciones llamadas `comments`:

```js
import { collectionGroup } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

const db = useFirestore()
const allComments = useCollection(collectionGroup(db, 'comments'), {
  ssrKey: 'all-comments',
})
```

Los resultados no incluyen el ID del ticket. Guárdalo en cada comentario, o conserva la [`ref` del documento](#Document-s-ref-Firestore-only-) y lee `comment.ref?.parent.parent?.id`. Tus Security Rules deben permitir la consulta con un bloque `match /{path=**}/comments/{commentId}`, y para filtrarla u ordenarla hace falta un índice de grupo de colecciones. Solo usa el ID del documento padre como ID del ticket para rutas como `tickets/{ticketId}/comments/{commentId}`. Los comentarios de la raíz no tienen documento padre.

## Añadidos de VueFire %{#VueFire-additions}%

VueFire añade algunas propiedades al snapshot de datos para que sea más fácil trabajar con él.

### El `id` del documento %{#Document-s-id}%

Por defecto, VueFire añade el ID del documento o la clave de la base de datos como propiedad `id` no enumerable. El operador de propagación omite esta nueva propiedad. Si el objeto almacenado ya tiene un `id` enumerable, VueFire sustituye su valor y la propagación lo conserva. Para valores primitivos de Realtime Database se conservan ambos campos de `{ $value, id }`. Elige explícitamente qué campos volver a escribir.

<FirebaseExample>

```js
this.user.id // -KguCoSMemQZw3JD6EPh
// el id no es enumerable
Object.keys(this.user).includes('id') // false

// procede originalmente del atributo `key`
dbRef(db, 'users/-KguCoSMemQZw3JD6EPh').key // '-KguCoSMemQZw3JD6EPh'
// Más información en https://firebase.google.com/docs/reference/js/database.datasnapshot.md#datasnapshotkey
```

```js
this.user.id // jORwjIykFn1NmkdzTkhU
// el id no es enumerable
Object.keys(this.user).includes('id') // false

// procede originalmente del atributo `id`
doc(collection(db, 'users'), 'jORwjIykFn1NmkdzTkhU').id // 'jORwjIykFn1NmkdzTkhU'
// Más información en https://firebase.google.com/docs/reference/js/firestore_.documentreference.md#documentreferenceid
```

</FirebaseExample>

Puedes personalizar este comportamiento con la [opción `serialize`/`converter`](./global-options.md#Custom-serialize-converter). Ten en cuenta que, en ambos casos, **debes conservar la propiedad `id` para que VueFire funcione correctamente**.

### La `ref` del documento (solo Firestore) %{#Document-s-ref-Firestore-only-}%

Para actualizar o borrar un documento, normalmente basta con su `id`:

```js
updateDoc(doc(db, 'todos', todo.id), { done: true })
```

Si el código no conoce la colección, por ejemplo con los resultados de un grupo de colecciones, añade la referencia en un converter:

```ts
import {
  collection,
  type DocumentReference,
  type FirestoreDataConverter,
  updateDoc,
} from 'firebase/firestore'
import { markRaw } from 'vue'
import { useCollection, useFirestore } from 'vuefire'

interface Todo {
  text: string
  done: boolean
  readonly id: string
  readonly ref?: DocumentReference
}

const converter: FirestoreDataConverter<Todo> = {
  toFirestore: (todo) => todo,
  fromFirestore(snapshot, options) {
    // no enumerable, como el `id` que VueFire añade por defecto
    return Object.defineProperties(snapshot.data(options), {
      id: { value: snapshot.id },
      ref: { value: markRaw(snapshot.ref) },
    }) as Todo
  },
}

const source = collection(useFirestore(), 'todos').withConverter(converter)
const todos = useCollection(source)

async function complete(todo: Todo) {
  if (!todo.ref) return false
  await updateDoc(todo.ref, { done: true })
  return true
}
```

- No quites `markRaw()`. Sin él, leer `todo.ref` desde un binding lanza un `TypeError`.
- Mantén la propiedad como no enumerable. VueFire trata una referencia enumerable como una [referencia anidada](#References-Firestore-only-), y una escritura la guardaría en el documento. Una propagación como `{ ...todo }` omite `ref`.
- Si tus documentos ya tienen un campo `ref`, elige otro nombre.
- `withConverter()` se aplica a los documentos de esa fuente. Las referencias anidadas sin converter propio usan el [converter global](./global-options.md#Custom-serialize-converter), así que define `globalFirestoreOptions.converter` para que también tengan `ref`.
- Con [SSR](./ssr.md), `ref` existe en el servidor pero no se serializa. Tras la hidratación, `todo.ref` sigue siendo `undefined` hasta que el cliente recibe los datos, aunque `pending` sea `false`. Comprueba `todo.ref` en el manejador de eventos y pide al usuario que vuelva a intentarlo si `complete()` devuelve `false`. Evita usar `ref` en la plantilla renderizada.

### GeoPoints (solo Firestore) %{#GeoPoints-Firestore-only-}%

VueFire conserva las instancias de [GeoPoint](https://firebase.google.com/docs/reference/js/firestore_.geopoint) de Firestore. Dado un documento con un campo `location`, lee `city.value.location.latitude` y `city.value.location.longitude` una vez cargado el documento.

### Timestamps (solo Firestore) %{#Timestamps-Firestore-only-}%

Usa `event.value.date.toDate()` para convertir un [Timestamp](https://firebase.google.com/docs/reference/js/firestore_.timestamp) de Firestore en un Date de JavaScript. Antes, comprueba que el documento y el campo existen. De forma predeterminada, VueFire estima los timestamps del servidor pendientes (`snapshotOptions: { serverTimestamps: 'estimate' }`). Pueden ser `null` si cambias `snapshotOptions` o usas un converter que ignora las opciones del snapshot. Consulta [cómo escribir timestamps](./writing-data.md#Server-timestamps) en ambas bases de datos.

### Referencias (solo Firestore) %{#References-Firestore-only-}%

En Firestore puedes almacenar [referencias anidadas](https://firebase.google.com/docs/firestore/manage-data/structure-data). Puedes verlas como punteros a documentos dentro de un documento. VueFire vincula automáticamente las referencias que encuentra en colecciones y documentos. Esto también funciona con referencias anidadas (referencias que se encuentran dentro de referencias vinculadas). De forma predeterminada, VueFire se detiene en ese nivel (2 niveles de anidamiento), pero puedes cambiarlo con `maxRefDepth`.

Supongamos que hay unos _usuarios_ con _documentos_ que otros _usuarios_ están viendo. Este podría ser **users/1**:

```js
{
  name: 'Claire',
  documents: [
    // El documento se guarda en otro lugar. Aquí solo guardamos una referencia
    doc(collection(db, 'documents'), 'gift-list'),
  ],
}
```

En el ejemplo anterior, `documents` es un array de referencias. Veamos el documento identificado por `gift-list`:

```js
{
  content: '...',
  sharedWith: [
    doc(collection(db, 'users'), '2'),
    doc(collection(db, 'users'), '3'),
  ]
}
```

`sharedWith` también es un array de referencias, pero esas referencias son usuarios. Los usuarios también contienen referencias a documentos, así que, si vinculáramos automáticamente todas las referencias anidadas, podríamos acabar con una vinculación que consume memoria sin fin. De forma predeterminada, si vinculamos `users/1` con VueFire, esto es lo que obtenemos:

```js
{
  name: 'Claire',
  documents: [
    {
      content: '...',
      sharedWith: [
        {
          name: 'Chris',
          documents: [
            'documents/chris-todo-list',
          ]
        },
        {
          name: 'Leon',
          documents: [
            'documents/leon-todo-list',
            'documents/leon-book',
          ],
        },
      ],
    },
  ],
}
```

`documents.sharedWith.documents` acaban siendo arrays de strings. Esos strings son en realidad _rutas_ que puedes pasar a `doc()`, como en `doc(db, 'documents/leon-book')`, para obtener la referencia real al documento. Al ser un string en lugar de una referencia, es posible mostrar como texto plano un documento vinculado con VueFire.

Puedes personalizar este comportamiento con la [opción `maxRefDepth`](/api/vuefire/interfaces/UseDocumentOptions.html#maxRefDepth):

```js
// sobrescribe el valor predeterminado de 2 para maxRefDepth
useDocument(doc(db, 'users/1'), { maxRefDepth: 1 })
```

Encontrarás más información sobre [cómo escribir referencias en la base de datos](./writing-data.md#References) en la sección [Escribir datos](./writing-data.md).

<!-- next -->
En `main` (aún sin publicar, previsto para VueFire 3.5), puedes usar `waitForRefs: true` para mostrar un documento solo cuando se hayan cargado sus referencias.

De forma predeterminada, un documento aparece en cuanto llega, con rutas en lugar de las referencias que aún se están cargando. Con `waitForRefs`, esas rutas no aparecen mientras tanto:

```js
useDocument(doc(db, 'users/1'), { waitForRefs: true })
```

- En la primera carga, el ref de `useDocument()` sigue siendo `undefined` hasta que llegan el documento y sus referencias. Hasta entonces, `pending` sigue en `true`.
- Cuando cambias a otro documento, o un cambio añade o sustituye una referencia, el ref conserva la versión anterior hasta que la nueva esté completa. Si cambia el mismo documento, `pending` sigue en `false`. Usa `reset: true` para vaciar el ref al instante al cambiar de documento.
- Tras el renderizado en el servidor, los datos hidratados siguen en pantalla hasta que las referencias se vuelven a cargar en el navegador.

Si falla la primera lectura o conversión de una referencia, el documento puede cargarse con la ruta de la referencia. Una referencia a un documento que no existe pasa a ser `null`. Si una lectura o conversión posterior falla, la referencia conserva su último valor, salvo que se deniegue el acceso o que el documento referenciado esté esperando sus propias referencias. En esos casos, VueFire sustituye el valor por la ruta. Si se deniega el acceso, el documento superior que esté esperando pasa a ser `null` hasta que la nueva versión esté lista. Si VueFire descarta una actualización en curso por otro motivo, solo vacía ese documento si la versión anterior contiene un objeto en la ruta afectada.

Como de costumbre, si se produce un error, se asigna `error` y se rechaza de inmediato la `promise` pendiente. En ese momento `pending` pasa a `false`, aunque otras referencias sigan cargándose.

Cuando la nueva versión elimina o sustituye una referencia, VueFire deja de escuchar la referencia anterior de inmediato. Si después se revoca el acceso, sus datos pueden seguir visibles hasta que se cargue la nueva versión.

Las referencias más profundas que `maxRefDepth` se quedan como rutas. La opción funciona con `useDocument()` y con `$firestoreBind()` sobre un documento. No cambia las colecciones, que ya tienen `wait` para su primera carga. Para activarla en todos los documentos, asigna `globalFirestoreOptions.waitForRefs = true`.
<!-- end -->

### Valores primitivos (solo Database) %{#Primitive-values-Database-only-}%

En Realtime Database puedes hacer _push_ de valores primitivos como strings, números, booleanos, etc. Al llamar a `useDatabaseList()` sobre una referencia de la base de datos que contiene valores primitivos, **obtendrás un valor ligeramente distinto**. En lugar de un array de valores, obtendrás un array de objetos **con una propiedad `$value` y otra `id`**. Esto se debe a que VueFire necesita llevar el control de la clave de cada valor para poder añadirlos, actualizarlos o eliminarlos.

```js
import { ref as databaseRef, push } from 'firebase/database'

const numbersRef = databaseRef(db, 'numbers')
// añade algunos números
push(numbersRef, 24)
push(numbersRef, 7)
push(numbersRef, 10)

const numberList = useDatabaseList(numbersRef)
// [{ $value: 24, id: '...' }, { $value: 7, id: '...' }, { $value: 10, id: '...' }]
// ten en cuenta que el orden puede ser distinto
```

## TypeScript %{#TypeScript}%

Para imponer un tipo, solo tienes que pasar un tipo genérico al usar los distintos composables:

<FirebaseExample>

```ts
const contacts = useDatabaseList<Contact>(dbRef(db, 'contacts'))
const settings = useDatabaseObject<Settings>(dbRef(db, 'settings/someId'))
```

```ts
const contacts = useCollection<Contact>(collection(db, 'contacts'))
const settings = useDocument<Settings>(
  doc(collection(db, 'settings'), 'someId')
)
```

</FirebaseExample>

Las anotaciones de tipo solo ayudan en tiempo de compilación. Usa `withConverter()` para comprobar los campos al leer documentos de Firestore.

### `.withConverter()` de Firestore %{#Firestore-withConverter-}%

<!-- stable -->

En VueFire 3.4 (versión estable), una excepción en el converter de una colección en vivo puede interrumpir el snapshot inicial y dejar la vinculación en estado pendiente.

<!-- end -->

<!-- next -->

Evita lanzar excepciones desde el converter de una colección en vivo. En `main` (aún sin publicar, previsto para VueFire 3.5), una excepción establece `error` y detiene la vinculación, así que un solo documento no válido interrumpe las actualizaciones de toda la colección.

<!-- end -->

Este ejemplo muestra `Untitled todo` cuando el texto falta o no es válido, y solo considera completada una tarea cuando el valor es el booleano `true`. Estos valores predeterminados se aplican a los datos mostrados. No modifican el documento almacenado.

```ts
import { collection, type FirestoreDataConverter } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

interface Todo {
  readonly id: string
  text: string
  done: boolean
}

const converter: FirestoreDataConverter<Todo> = {
  toFirestore: ({ id, ...fields }) => fields,
  fromFirestore(snapshot, options) {
    const data = snapshot.data(options)
    const todo = {
      id: snapshot.id,
      text: typeof data.text === 'string' ? data.text : 'Untitled todo',
      done: data.done === true,
    }
    // Mantén el ID del documento como no enumerable, igual que hace VueFire de forma predeterminada.
    return Object.defineProperty(todo, 'id', { enumerable: false, writable: false })
  },
}

const source = collection(useFirestore(), 'todos').withConverter(converter)
const todos = useCollection(source)
```

Devuelve datos simples y serializables para el [SSR](./ssr.md). Desde VueFire 3.3, las instancias de clase anidadas conservan sus métodos, pero VueFire no sigue las referencias a documentos que contengan. Realtime Database usa en su lugar un [serializador](./global-options.md).
