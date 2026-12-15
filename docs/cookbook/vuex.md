---
description: Keep a Firebase binding in a Vue component and commit changes to a Vuex store with a mutation.
---

# Use VueFire with Vuex

A VueFire binding can live in a component while a Vuex mutation stores the result. This approach works with Vuex strict mode because the listener updates its own ref and the store changes through a mutation.

## Create the store

```js
// src/store.js
import { createStore } from 'vuex'

export const store = createStore({
  strict: true,
  state: () => ({ todos: [] }),
  mutations: {
    replaceTodos(state, todos) {
      state.todos = todos
    },
  },
})
```

Install the store with `app.use(store)` before mounting your [Vue app](/guide/getting-started.md#Setup).

## Copy the fields your store needs

```vue
<script setup>
import { watchEffect } from 'vue'
import { useStore } from 'vuex'
import { collection } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

const store = useStore()
const todos = useCollection(collection(useFirestore(), 'todos'))

watchEffect(() => {
  const rows = todos.value.map(({ id, text }) => ({ id, text }))
  store.commit('replaceTodos', rows)
})
</script>

<template>
  <p>{{ store.state.todos.length }} todos</p>
</template>
```

The explicit mapping preserves VueFire's non-enumerable `id`. The subscription stops when this component unmounts. Place the binding in your root component if it should stay active across routes.

For user-specific data, stop the binding with `todos.stop()` before clearing the store on sign-out. Otherwise the next update can put private data back into the store. Create a new binding for the next user.

To save edits, [write to Firebase](/guide/writing-data.md). For Pinia or existing Vue refs, see [binding to a target](./subscriptions-external.md).
