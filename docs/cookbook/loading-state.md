---
description: Distinguish an initial load from an empty Firebase result or a failed read using the pending and error refs in VueFire.
---

# Loading, empty and error states

A collection starts with an empty array. Check `pending` and `error` before deciding whether to display an empty state. This example assumes you have [registered VueFire](/guide/getting-started.md#Setup) and created a Firestore collection called `todos`.

```vue
<script setup>
import { collection } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

const { data: todos, pending, error } = useCollection(
  collection(useFirestore(), 'todos')
)
</script>

<template>
  <section aria-label="Todos" :aria-busy="pending">
    <p v-if="error" role="alert">Could not load todos. Check your access.</p>
    <p v-else-if="pending" role="status">Loading todos…</p>
    <p v-else-if="!todos.length">No todos yet. Add your first one.</p>
    <ul v-else>
      <li v-for="todo in todos" :key="todo.id">{{ todo.text }}</li>
    </ul>
  </section>
</template>
```

First [set up Realtime Database](../guide/getting-started.md#Collections-Lists), add `databaseURL` to your Firebase configuration and set `todos/first/text` to `Buy milk` in that database. For Realtime Database, replace the script with the following and keep the template.

```vue
<script setup>
import { ref as dbRef } from 'firebase/database'
import { useDatabase, useDatabaseList } from 'vuefire'

const { data: todos, pending, error } = useDatabaseList(
  dbRef(useDatabase(), 'todos')
)
</script>
```

## Test the states

1. Open the app with an empty, readable `todos` source. Expect the empty message once the initial read finishes.
2. [Add a todo](/guide/writing-data.md). The list should replace the empty message.
3. In a [local emulator](./prototyping.md), deny the read and reload. Expect the access message. Restore the rule and reload to test recovery.

Since version 3.3, VueFire clears data when permission is denied. This is why the error check comes before the empty check. A failed write is separate from a failed subscription. Catch it in the form's submit handler.
