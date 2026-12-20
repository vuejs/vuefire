---
description: Declare Firebase bindings in Vue components with the Options API or bind and unbind a source from a method.
---

# Options API Realtime Data

With the Options API, declare a fixed source in `firebase` or `firestore`, or bind it from a method when the source changes. Both approaches keep the component's data in sync until unmount. Use the [Firebase SDK to write changes](./writing-data.md).

## Setup

<!-- stable -->
With VueFire 3.3.0, the Options API examples below require Vue 3.3 or later. On Vue 2.7 or Vue 3.2, use the [Composition API](./getting-started.md#Composition-API) for database bindings.
<!-- end -->

<!-- next -->
**VueFire 3.4 (unreleased)**

The Options API setup below uses Vue 3. For [Vue 2.7](./getting-started.md#Vue-2), import `createApp` from `vue-demi` and pass the database modules to `VueFire(app, options)`.
<!-- end -->

Add the module for each database you use to the [Vue plugin](./getting-started.md#Setup). This Vue 3 example enables both.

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

Options passed to these modules apply to Options API bindings. See [global options](./global-options.md) for defaults shared with the Composition API.

## Declarative binding

Declare a matching property in `data()`. Initialize lists as empty arrays and single records as `null`.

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

## Programmatic binding

For a changing ID, watch a prop and bind to the new source. The bind methods return a promise for the initial read. Rebinding the same property removes the old subscription.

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

## Unbinding / Unsubscribing to changes

While VueFire will automatically unbind any reference bound in a component whenever needed, you may still want to do it on your own to stop displaying updates on a document or collection or because the user logged out and they do not have the permissions anymore.

<FirebaseExample>

```js
// unsubscribe from Database updates
this.$databaseUnbind('user')
this.$databaseUnbind('documents')
```

```js
// unsubscribe from Firestore updates
this.$firestoreUnbind('user')
this.$firestoreUnbind('documents')
```

</FirebaseExample>

Each call below is an alternative. Bind the property again before trying another call, since the first one removes the binding.

By default, VueFire **does not reset** a bound property but you can customize this behavior by providing a second argument to `$databaseUnbind()` or `$firestoreUnbind()`:

<FirebaseExample>

```js
// default behavior: leave the property unchanged after unbinding
this.$databaseUnbind('user')
// same as
this.$databaseUnbind('user', false)
// Afterwards this.user will retain its value, e.g. { name: 'Eduardo' }

// if you set the second parameter to `true`, the property will be reset to a standard value
// for references bound as primitives or objects, this standard value is `null`
this.$databaseUnbind('user', true)
// Afterwards, this.user === null.

// for references bound as arrays, this standard value is an empty array
this.$databaseUnbind('documents', true)
// this.documents === []

// you can specify what value to reset the property to, using a function instead of `true`
this.$databaseUnbind('user', () => ({ name: 'unregistered' }))
// this.user === { name: 'unregistered' }

```

```js
// By default the property keeps its current value.
this.$firestoreUnbind('user')
this.$firestoreUnbind('user', false)
// this.user === { name: 'Eduardo' }

// Pass true to reset a document to null.
this.$firestoreUnbind('user', true)
// this.user === null

// using the function syntax to customize the value
this.$firestoreUnbind('user', () => ({ name: 'unregistered' }))
// this.user === { name: 'unregistered' }

// Pass true to reset a collection to an empty array.
this.$firestoreUnbind('documents', true)
// this.documents === []
```

</FirebaseExample>

It's also possible to customize this behavior at the time of _binding_ by using the `reset` option:

<FirebaseExample>

```js
// using a boolean value for reset
await this.$databaseBind('user', userRef)
this.$databaseBind('user', otherUserRef, { reset: true })
// before the user has been fetched for the first time, you will have
// this.user === null
```

```js
// using a boolean value for reset
await this.$firestoreBind('user', userRef)
this.$firestoreBind('user', otherUserRef, { reset: true })
// before the user has been fetched for the first time, you will have
// this.user === null
```

</FirebaseExample>

You can change this behavior globally as well when adding the Options API module:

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
