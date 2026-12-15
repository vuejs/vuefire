---
description: Set default Firestore and Realtime Database binding options for the Vue Composition API and Options API.
---

# Firestore and Database global Options

Set defaults before creating bindings. They affect both the Composition API and Options API. Change an individual binding's options when only one component needs different behavior. In SSR apps, keep shared defaults independent of the current user.

## Custom `serialize`/`converter`

Keep the original `id` so VueFire can identify records. The default serializers attach a non-enumerable ID. Modify the returned object directly to preserve it. The examples below add a display label for each record.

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
