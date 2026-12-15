---
description: Pass an existing Vue ref as a VueFire binding target and manage the subscription lifetime in a Pinia store.
---

# Bind Firebase data to an existing ref

To reuse a Vue ref, pass it as the `target` of a binding. VueFire updates the ref when the source changes. The listener belongs to the scope where you create it.

```vue
<script setup>
import { ref } from 'vue'
import { collection } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

const todos = ref([])
const source = collection(useFirestore(), 'todos')
const { pending, error } = useCollection(source, { target: todos })
</script>

<template>
  <p v-if="error">Could not load todos.</p>
  <p v-else-if="pending">Loading…</p>
  <p v-else>{{ todos.length }} todos</p>
</template>
```

## Pinia

Create one binding in a [Pinia setup store](https://pinia.vuejs.org/cookbook/composables.html#setup-stores) to share a list between components. Install VueFire and Pinia before using the store.

```js
import { defineStore } from 'pinia'
import { collection } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

export const useTodoStore = defineStore('todos', () => {
  const todos = useCollection(collection(useFirestore(), 'todos'))
  return { todos }
})
```

The store can outlive individual components. For user-specific data, use a [reactive source](../guide/realtime-data.md#Switch-subscriptions) that becomes `null` on sign-out, and pass `{ reset: true }` so the store doesn't keep the previous user's data. Use the [Firebase SDK for writes](../guide/writing-data.md) and [await pending reads](../guide/ssr.md#Usage-outside-of-components) when rendering outside a component.
