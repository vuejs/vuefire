---
description: Use Firestore for a shared todo list and Realtime Database for a status message in the same Vue app.
---

# Use both Firebase databases in Vue

An app can use Firestore for a shared todo list and Realtime Database for a separate status message. Both SDKs use the same Firebase app. They have independent data and Security Rules.

## Prepare the data

[Register VueFire](/guide/getting-started.md#Setup) and set `databaseURL` in the web configuration, or [connect both emulators](./prototyping.md). Give the app read access to these two sources.

| Database | Path | Example data |
| --- | --- | --- |
| Firestore | `todos/first` | A document with `text` set to `Buy milk` |
| Realtime Database | `status` | An object with `message` set to `Shopping today` |

## Display both sources

```vue
<script setup>
import { ref as dbRef } from 'firebase/database'
import { collection } from 'firebase/firestore'
import {
  useCollection,
  useDatabase,
  useDatabaseObject,
  useFirestore,
} from 'vuefire'

const status = useDatabaseObject(dbRef(useDatabase(), 'status'))
const todos = useCollection(collection(useFirestore(), 'todos'))
</script>

<template>
  <p v-if="status">{{ status.message }}</p>
  <ul>
    <li v-for="todo in todos" :key="todo.id">{{ todo.text }}</li>
  </ul>
</template>
```

Change `status/message` and verify the message updates without changing the list. Then edit a todo in Firestore. Handle [loading and error states](./loading-state.md) separately so a failed status read does not hide readable todos.

Writing to one database does not update the other. If you need a single atomic write, keep the records that must change together in the same database.
