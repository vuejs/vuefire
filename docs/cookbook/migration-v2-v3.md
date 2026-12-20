---
description: Migrate VueFire 2 bindings to VueFire 3 and update existing Vue components for the modular Firebase SDK.
---

# Upgrading to VueFire v3

VueFire 3 uses the modular Firebase SDK. On Vue 2.7, install [`vue-demi` as a direct dependency](../guide/getting-started.md#Vue-2) and register VueFire on the app. Render your bindings in a child component so it can inject the Firebase app.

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
With VueFire 3.3.0, the Options API examples below require Vue 3.3 or later. On Vue 2.7 or Vue 3.2, use the [Composition API](../guide/getting-started.md#Composition-API) for database bindings.
<!-- end -->

<!-- next -->
**VueFire 3.4 (unreleased)**

The Options API setup below uses Vue 3. For [Vue 2.7](../guide/getting-started.md#Vue-2), import `createApp` from `vue-demi` and pass the database modules to `VueFire(app, options)`.
<!-- end -->

Therefore, these are the requirements to upgrade to VueFire v3:

- Vue 2.7 or Vue 3.2+
- Use Firebase SDK v9 or higher

## General recommendations

VueFire 3 introduces a Composition API that is more flexible and powerful than the Options API. However, it keeps the existing Options API as close as possible to the existing version in v2. Internally, it is implemented as a wrapper around the Composition API.

Replace `$rtdbBind()` and `$rtdbUnbind()` with `$databaseBind()` and `$databaseUnbind()` when migrating to VueFire 3.

## Deprecations

The `firestorePlugin` and `rtdbPlugin` are now deprecated in favor of _modules_. They are still available but will be removed in the next major version. You should use `VueFire`, `VueFireFirestoreOptionsAPI` and `VueFireDatabaseOptionsAPI` instead:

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

## Breaking changes

### Removal of `serialize` option for Firestore

Firestore supports a native equivalent of the `serialize` option: [Firestore Data Converter](https://firebase.google.com/docs/firestore/query-data/get-data#custom_objects). You can use it to convert your data to a class instance. This is the recommended way to use Firestore with VueFire **and make it typesafe**.

For **Options API** bindings, replace `serialize` with the `converter` option of `VueFireFirestoreOptionsAPI()`. To set a default for both the Composition API and Options API, use [`globalFirestoreOptions.converter`](../guide/global-options.md).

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

Like its predecessor `serialize`, the default converter adds the `id` property to your data. A custom converter replaces it, so import `firestoreDefaultConverter` and reuse it to keep the `id`.

If you were using it locally when calling `$bind()`, you should now use the `.withConverter()` method on your data source. You can reuse the default converter and extend it:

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

### Rename `$bind` to `$firestoreBind`

The `$bind` method is now called `$firestoreBind` to avoid conflicts with other libraries. In the same way, `$unbind` is now called `$firestoreUnbind`.

### Rename `$rtdbBind` to `$databaseBind`

The `$rtdbBind` method is now called `$databaseBind` to have a consistent naming that aligns with the Firebase SDK. In the same way, `$rtdbUnbind` is now called `$databaseUnbind`.

### Default changes to `reset` and `wait`

The default value of `reset` is now `false` and the default value of `wait` is now `true`. This should be seen as an enhancement as it makes it easier to load new _documents_ or _collections_ without affecting the view while data is being fetched for the first time from Firebase. If you wish the old behavior, you can enforce these settings globally:

```ts
app.use(VueFire, {
  firebaseApp,
  modules: [
    VueFireFirestoreOptionsAPI({
      // same behavior as vuefire v2
      reset: true,
      wait: false,
    }),
    VueFireDatabaseOptionsAPI({
      // same behavior as vuefire v2
      reset: true,
      wait: false,
    }),
  ]
})
```

## Vuexfire

::: tip
If you are using [Pinia](https://pinia.vuejs.org/), make sure to check the [Pinia guide](./subscriptions-external.md#Pinia) instead.
:::

As of VueFire 3, Vuexfire doesn't have an exact replacement. This is because Pinia has become the new defacto store solution for Vue.

Find a guide on how to use VueFire with Vuex [here](./vuex.md).
