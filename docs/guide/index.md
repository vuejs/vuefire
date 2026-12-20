---
description: Choose a Vue or Nuxt setup and learn how VueFire keeps Firebase data, signed-in users and file uploads reactive.
---

# Introduction

VueFire connects Firebase to Vue's reactivity system. Start with the [Vue guide](./getting-started.md) or the [Nuxt guide](/nuxt/getting-started.md) to display a list of todos in your app.

Upgrading an existing app? Check the [VueFire 3.4 changes](./upgrading.md) or the [Nuxt VueFire 1.3 checklist](/nuxt/upgrading.md).

## Why VueFire

The Firebase JS SDK lets you subscribe to changes in Cloud Firestore or Realtime Database. In a Vue component, you need to store the results in a ref and stop the listener when the component unmounts.

Here is a simple list using the modular Firebase SDK. Both examples assume you have [initialized Firebase](./getting-started.md#Setup) in `firebase.js`. Switch between databases using the buttons above each example.

<FirebaseExample id="original">

```vue
<script setup>
import { onUnmounted, ref } from 'vue'
import { getDatabase, onValue, ref as dbRef } from 'firebase/database'
import { firebaseApp } from './firebase'

const todos = ref([])
const source = dbRef(getDatabase(firebaseApp), 'todos')
const unsubscribe = onValue(source, (snapshot) => {
  const items = []
  snapshot.forEach((child) => {
    items.push({ ...child.val(), id: child.key })
  })
  todos.value = items
})

onUnmounted(unsubscribe)
</script>
```

```vue
<script setup>
import { onUnmounted, ref } from 'vue'
import { collection, getFirestore, onSnapshot } from 'firebase/firestore'
import { firebaseApp } from './firebase'

const todos = ref([])
const source = collection(getFirestore(firebaseApp), 'todos')
const unsubscribe = onSnapshot(source, (snapshot) => {
  todos.value = snapshot.docs.map((doc) => ({ ...doc.data(), id: doc.id }))
})

onUnmounted(unsubscribe)
</script>
```

</FirebaseExample>

With VueFire registered, pass the same source to a composable. VueFire creates the ref, keeps the list in sync and unsubscribes when the component unmounts.

<FirebaseExample id="getting-started">

```vue
<script setup>
import { ref as dbRef } from 'firebase/database'
import { useDatabase, useDatabaseList } from 'vuefire'

const todos = useDatabaseList(dbRef(useDatabase(), 'todos'))
</script>
```

```vue
<script setup>
import { collection } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

const todos = useCollection(collection(useFirestore(), 'todos'))
</script>
```

</FirebaseExample>

Use `todos` directly in your template. The examples above subscribe to a fixed database reference. Reassigning a variable that holds that reference won't switch subscriptions.

To switch subscriptions when the source changes, pass a getter, a computed ref or a `shallowRef` to the composable. VueFire can also follow [nested Firestore references](./realtime-data.md#References-Firestore-only-).

[Build your first list with Vue](./getting-started.md) or [set up Nuxt VueFire](/nuxt/getting-started.md).
