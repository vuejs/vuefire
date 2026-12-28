---
description: Bind Firestore documents and collections or Realtime Database paths to Vue refs, change sources and stop listeners.
---

# Realtime Data

VueFire binds a Firebase source to a Vue ref. Call the composable during component setup, use the ref in your template and let VueFire manage the listener. [Nuxt users can use auto-imports](/nuxt/realtime-data.md). For component options, see the [Options API](./options-api-realtime-data.md).

| Source | List | Single record |
| --- | --- | --- |
| Firestore | `useCollection()` | `useDocument()` |
| Realtime Database | `useDatabaseList()` | `useDatabaseObject()` |

## Declarative realtime data

Start with [the Vue setup](./getting-started.md). These examples use the same `todos` list. Switch databases with the icons above the code. The remaining snippets assume you have the corresponding `db` and SDK imports in scope.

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

Here `first` is a literal key or document ID, independent of list order. Treat the returned data as readonly. Use [queries](./querying.md) to sort or filter data and [Firebase writes](./writing-data.md) to save changes.

### Choose a Firestore database

`useFirestore()` returns the `(default)` database of the Firebase app installed with VueFire. A string selects an app, so `useFirestore('shop')` returns the default database of the app named `shop`.

<!-- next -->
On `main` (unreleased, planned for VueFire 3.5), pass `databaseId` to select a named database.

For named databases, use `firebase@9.23.0` or later. If you use the Firestore emulator, call `connectFirestoreEmulator()` on each database instance before reading or writing data.

VueFire hydrates named databases separately. Within one SSR request, the default databases of different Firebase apps share `state.f`. If two apps read the same path, give each binding a distinct `ssrKey` so it hydrates with the right value. Use the same keys on the server and in the browser.

If you convert the results of `usePendingPromises()` to a `Map`, use distinct keys even for named databases. Otherwise both collections below use `todos` and the second entry overwrites the first.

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

To use the `archive` database of a Firebase app you’ve already initialized as `shop`, call `useFirestore({ appName: 'shop', databaseId: 'archive' })`.

For SSR, deploy the server and browser bundles together. When a page uses a named database, older VueFire clients fetch Firestore data again, including data from the default database.

For manual SSR, filter the default database with `Object.keys(state.f)` before serialization. If older clients can still load the page, pass `state.databases ? { ...state, f: {} } : state` to `devalue` after filtering. This keeps the legacy cache empty. The Nuxt module on `main` handles this step for you.
<!-- end -->

<!-- next -->
### Look up documents by ID

On `main` (unreleased, planned for VueFire 3.5), `useCollectionMap()` binds a Firestore collection or query as an object keyed by document ID. Use it when your code looks documents up by their ID.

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

It takes the same options as `useCollection()` and returns the same `pending`, `error`, `promise` and `stop` properties, with `promise` resolving to the object. VueFire creates a new object when documents are added, changed or removed. If the collection's converter throws, the binding sets `error` and stops updating.

A missing ID is `undefined`, so check that a document exists before reading its fields. The object has no prototype. An ID such as `constructor` never finds a built-in member, and methods such as `todos.hasOwnProperty()` don't exist. Use `id in todos` to check for a document.

JavaScript lists array-index keys such as `42` first in numeric order. Other IDs, including `01`, follow the query order. Use `useCollection()` when order matters.

A collection group query can return several documents with the same ID. The object keeps only the last one in query order, and VueFire warns about it in development. Use `useCollection()` to keep all of them.

With SSR, give queries an `ssrKey` as with `useCollection()`. Both composables can bind the same source on one page. In the results of `usePendingPromises()`, the keys of these objects end in `//map`. Leave the `//map` suffix out of custom `ssrKey` values to avoid collisions. If you supply a `target`, use `shallowRef()` so Vue keeps IDs such as `__v_raw` intact.
<!-- end -->

### Switch subscriptions

Pass a getter, a computed ref or a `shallowRef` when the source can change. Return `null` while no source is available. For example, [enable Authentication](./auth.md) and listen to the signed-in user's contacts.

<FirebaseExample>

```js
import { useCurrentUser } from 'vuefire'

const user = useCurrentUser()
const contacts = useDatabaseList(
  () =>
    user.value ? dbRef(db, 'users/' + user.value.uid + '/contacts') : null,
  // clear the previous user's contacts when the source changes
  { reset: true }
)
```

```js
import { useCurrentUser } from 'vuefire'

const user = useCurrentUser()
const contacts = useCollection(
  () =>
    user.value ? collection(db, 'users', user.value.uid, 'contacts') : null,
  // clear the previous user's contacts when the source changes
  { reset: true }
)
```

</FirebaseExample>

When the user changes, VueFire stops the previous listener. By default, the data keeps its last value until the new source loads, even when the source becomes `null`. The `reset: true` option clears it right away, so the previous user's data doesn't stay on screen after sign-out. Protect the underlying records with Firebase Security Rules.

### Subscription state

Destructure the binding to access the initial loading state, errors and the promise for the current read.

```js
const { data: todos, pending, error, promise } = useCollection(
  collection(db, 'todos')
)
```

Use `pending` and `error` in the template before showing an empty list. In JavaScript, await `promise.value` for the current result. These extra properties are non-enumerable, so destructure them by name. A spread such as `{ ...todos }` will omit them.

**Starting with VueFire 3.4**, after Firestore reports `permission-denied` or `unauthenticated`, VueFire waits on the client for server confirmation before showing data when you bind the same document or query again in the same Firestore instance. Offline, that subscription stays pending and a `once: true` read fails. Other sources can still use the cache. This check lives in memory and leaves the Firestore cache intact. VueFire compares document paths and uses `queryEqual()` for queries, ignoring data converters.

This applies to direct bindings after VueFire receives the error. It does not cover references expanded inside another document or values your app retains. Use `reset: true` to clear the previous value when switching sources.

### Fetching data once

To fetch data only _once_, pass the [`once`](../api/vuefire/interfaces/UseDocumentOptions.html#once) option, which will automatically destroy the subscription as soon as the document or collection is completely fetched:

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

## Subcollections (Firestore only)

Reading a document doesn't read its subcollections. To list every ticket with its comments, bind `tickets` in the parent and give each ticket a child component that binds its own `comments` subcollection.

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

Each child opens its own listener and stops it when it is unmounted. With many tickets, render `TicketComments` only where the comments are visible, for example behind a `v-if`.

For manual [SSR](./ssr.md), preserve the non-enumerable `id` when serializing and restoring the payload. `TicketComments` requires `ticket.id` during hydration. `nuxt-vuefire` preserves it automatically.

If you need all comments at once, one [collection group query](https://firebase.google.com/docs/firestore/query-data/queries#collection-group-query) reads every collection named `comments`:

```js
import { collectionGroup } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

const db = useFirestore()
const allComments = useCollection(collectionGroup(db, 'comments'), {
  ssrKey: 'all-comments',
})
```

The results don't include the ticket ID. Store it in each comment, or keep the [document's `ref`](#Document-s-ref-Firestore-only-) and read `comment.ref?.parent.parent?.id`. Your security rules must allow the query with a `match /{path=**}/comments/{commentId}` block, and filtering or ordering it needs a collection group index. Only treat the parent ID as a ticket ID for paths matching `tickets/{ticketId}/comments/{commentId}`. A root comment has no parent document.

## VueFire additions

VueFire adds a few properties to the data snapshot to make it easier to work with.

### Document's `id`

By default, VueFire adds a non-enumerable `id` for the document ID or database key. A spread omits this new property. If the stored object already has an enumerable `id`, VueFire replaces its value and a spread keeps it. A spread also keeps both fields of `{ $value, id }` for primitive Realtime Database values. Map fields explicitly to control what you write back.

<FirebaseExample>

```js
this.user.id // -KguCoSMemQZw3JD6EPh
// the id is non enumerable
Object.keys(this.user).includes('id') // false

// it originally comes from the `key` attribute
dbRef(db, 'users/-KguCoSMemQZw3JD6EPh').key // '-KguCoSMemQZw3JD6EPh'
// More at https://firebase.google.com/docs/reference/js/database.datasnapshot.md#datasnapshotkey
```

```js
this.user.id // jORwjIykFn1NmkdzTkhU
// the id is non enumerable
Object.keys(this.user).includes('id') // false

// it originally comes from the `id` attribute
doc(collection(db, 'users'), 'jORwjIykFn1NmkdzTkhU').id // 'jORwjIykFn1NmkdzTkhU'
// More at https://firebase.google.com/docs/reference/js/firestore_.documentreference.md#documentreferenceid
```

</FirebaseExample>

This behavior can be customized through the [`serialize`/`converter` option](./global-options.md#Custom-serialize-converter). Note that in both cases, **you must keep the `id` property for VueFire to correctly work**.

### Document's `ref` (Firestore only)

To update or delete a document, its `id` is usually enough:

```js
updateDoc(doc(db, 'todos', todo.id), { done: true })
```

If the code doesn't know the collection, for example with collection group results, add the reference in a converter:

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
    // non-enumerable, like the `id` VueFire adds by default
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

- Keep `markRaw()`. Without it, reading `todo.ref` from a binding throws a `TypeError`.
- Keep the property non-enumerable. VueFire treats an enumerable reference as a [nested reference](#References-Firestore-only-), and a write would store it in the document. A spread such as `{ ...todo }` omits `ref`.
- If your documents already have a `ref` field, choose a different name.
- `withConverter()` applies to the documents of that source. Nested references without their own converter use the [global converter](./global-options.md#Custom-serialize-converter), so set `globalFirestoreOptions.converter` to give them a `ref` too.
- With [SSR](./ssr.md), `ref` exists on the server but isn't serialized. After hydration, `todo.ref` stays `undefined` until the client receives the data, even though `pending` is `false`. Check `todo.ref` in the event handler and ask the user to retry if `complete()` returns `false`. Keep `ref` out of the rendered template.

### GeoPoints (Firestore only)

VueFire preserves Firestore [GeoPoint](https://firebase.google.com/docs/reference/js/firestore_.geopoint) instances. Given a document with a `location` field, read `city.value.location.latitude` and `city.value.location.longitude` after the document loads.

### Timestamps (Firestore only)

Use `event.value.date.toDate()` to turn a Firestore [Timestamp](https://firebase.google.com/docs/reference/js/firestore_.timestamp) into a JavaScript Date. Check that the document and field exist first. VueFire estimates pending server timestamps by default (`snapshotOptions: { serverTimestamps: 'estimate' }`). They can be `null` if you change `snapshotOptions` or use a converter that ignores the snapshot options. See [writing timestamps](./writing-data.md#Server-timestamps) for both databases.

### References (Firestore only)

In Firestore you can store [Nested References](https://firebase.google.com/docs/firestore/manage-data/structure-data). You can think of this as pointers to Documents within a Document. VueFire automatically binds References found in Collections and Documents. This also works for nested references (References found in bound References). By default, VueFire will stop at that level (2 level nesting) but you can change that with `maxRefDepth`.

Given some _users_ with _documents_ that are being viewed by other _users_. This could be **users/1**:

```js
{
  name: 'Claire',
  documents: [
    // The document is stored somewhere else. Here we are only holding a reference
    doc(collection(db, 'documents'), 'gift-list'),
  ],
}
```

In the example above, `documents` is an array of References. Let's look at the document identified by `gift-list`:

```js
{
  content: '...',
  sharedWith: [
    doc(collection(db, 'users'), '2'),
    doc(collection(db, 'users'), '3'),
  ]
}
```

`sharedWith` is also an array of References, but those references are users. Users also contain references to documents, therefore, if we automatically bind every nested reference, we could end up with an infinite-memory-consuming binding. By default, if we bind `users/1` with VueFire, this is what we end up having:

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

`documents.sharedWith.documents` end up as arrays of strings. Those strings are actually _paths_ that can be passed to `doc()` as in `doc(db, 'documents/leon-book')` to get the actual reference to the document. By being a string instead of a Reference, it is possible to display a bound document with VueFire as plain text.

It is possible to customize this behavior by providing a [`maxRefDepth` option](../api/vuefire/interfaces/UseDocumentOptions.html#maxRefDepth):

```js
// override the default value of 2 for maxRefDepth
useDocument(doc(db, 'users/1'), { maxRefDepth: 1 })
```

Read more about [writing References to the Database](./writing-data.md#References) in the [writing data](./writing-data.md) section.

<!-- next -->
On `main` (unreleased, planned for VueFire 3.5), pass `waitForRefs: true` to show a document only once its references have loaded.

By default, a document appears as soon as it arrives, with paths in place of the references that are still loading. With `waitForRefs`, those paths don’t show up in between:

```js
useDocument(doc(db, 'users/1'), { waitForRefs: true })
```

- On the first load, the ref of `useDocument()` stays `undefined` until the document and its references have arrived. `pending` stays `true` until then.
- When you switch to another document, or a change adds or replaces a reference, the ref keeps the previous version until the new one is complete. `pending` stays `false` for a change to the same document. Use `reset: true` to clear the ref right away when switching documents.
- After server rendering, the hydrated data stays on screen until the references have loaded again in the browser.

If the first read or conversion of a reference fails, the document can still load with the reference’s path. A missing document becomes `null`. If a later read or conversion fails, the reference keeps its last value unless access is denied or the referenced document is waiting for its own references. In either case, VueFire replaces the value with its path. If access is denied, a waiting parent becomes `null` until its new version is ready. When VueFire discards an unfinished update for another reason, it clears a waiting parent only if the previous version contains an object at the affected path.

As usual, a failure sets `error` and rejects a pending `promise` right away. At that point `pending` becomes `false`, even if other references are still loading.

When a new version removes or replaces a reference, VueFire stops listening to the old reference immediately. If access is revoked after that, its data can remain visible until the new version loads.

References deeper than `maxRefDepth` stay as paths. The option works with `useDocument()` and with `$firestoreBind()` on a document. It doesn’t change collections, which have `wait` for their first load. To enable it for all documents, set `globalFirestoreOptions.waitForRefs = true`.
<!-- end -->

### Primitive values (Database only)

In Realtime Database, you can _push_ primitive values like strings, numbers, booleans, etc. When calling `useDatabaseList()` on a database ref containing primitive values, **you will get a slightly different value**. Instead of an array of values, you will get an array of objects **with a `$value` and an `id` property**. This is because VueFire needs to keep track of the key of each value in order to add, update, or remove them.

```js
import { ref as databaseRef, push } from 'firebase/database'

const numbersRef = databaseRef(db, 'numbers')
// add some numbers
push(numbersRef, 24)
push(numbersRef, 7)
push(numbersRef, 10)

const numberList = useDatabaseList(numbersRef)
// [{ $value: 24, id: '...' }, { $value: 7, id: '...' }, { $value: 10, id: '...' }]
// note the order might be different
```

## TypeScript

To enforce a type, you only need to pass a generic type when using the different composables functions:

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

Type annotations only help at compile time. Use `withConverter()` to check fields when reading Firestore documents.

### Firestore `.withConverter()`

<!-- stable -->

In VueFire 3.4 (stable), an exception in a live collection's converter can interrupt the initial snapshot and leave the binding pending.

<!-- end -->

<!-- next -->

Avoid throwing from a live collection's converter. On `main` (unreleased, planned for VueFire 3.5), an exception sets `error` and stops the binding, so one invalid document ends the updates of the whole collection.

<!-- end -->

This example displays `Untitled todo` for missing or invalid text and treats only the boolean `true` as complete. These defaults apply to the displayed data. They don't change the stored document.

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
    // Keep the document ID non-enumerable, as VueFire does by default.
    return Object.defineProperty(todo, 'id', { enumerable: false, writable: false })
  },
}

const source = collection(useFirestore(), 'todos').withConverter(converter)
const todos = useCollection(source)
```

Return plain, serializable data for [SSR](./ssr.md). Since VueFire 3.3, nested class instances retain their methods, but VueFire does not follow document references inside them. Realtime Database uses a [serializer](./global-options.md) instead.
