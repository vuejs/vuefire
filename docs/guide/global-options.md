---
description: Set default Firestore and Realtime Database binding options for the Vue Composition API and Options API.
---

# Firestore and Database global Options

Set defaults before creating bindings. They affect both the Composition API and Options API. Change an individual binding's options when only one component needs different behavior. In SSR apps, keep shared defaults independent of the current user.

## Custom `serialize`/`converter`

By default, VueFire adds a non-enumerable `id` for the document ID or database key. A spread omits this new property. If the stored object already has an enumerable `id`, VueFire replaces its value and a spread keeps it. A spread also keeps both fields of `{ $value, id }` for primitive Realtime Database values. Map fields explicitly to control what you write back.

The examples below add a display label directly to the returned object to preserve its `id`.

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

The extra label is for display. When [writing changes](./writing-data.md), send only the fields you intend to store.

To expose snapshot metadata in a client app, add a non-enumerable field in the Firestore converter. This keeps it out of object spreads without changing the default converter.

If your documents already use `$meta`, choose a different name for the metadata. This example preserves an existing field.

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

The collection listener skips changes that affect only metadata. After the server acknowledges a local write, `$meta.hasPendingWrites` can stay `true` until the document data changes again.
