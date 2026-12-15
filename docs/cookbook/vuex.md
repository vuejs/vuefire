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

Mount exactly one binding component for `store.state.todos`. Other components should read from the store. Unmounting the owner clears the list for everyone.

```vue
<script setup>
import { onBeforeUnmount, watchEffect } from 'vue'
import { useStore } from 'vuex'
import { collection } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

const store = useStore()
const todos = useCollection(collection(useFirestore(), 'todos'))

const stopCopy = watchEffect(() => {
  const rows = todos.value.map(({ id, text }) => ({ id, text }))
  store.commit('replaceTodos', rows)
})

let cleared = false
function clearUserTodos() {
  if (cleared) return
  cleared = true
  stopCopy()
  todos.stop()
  store.commit('replaceTodos', [])
}

onBeforeUnmount(clearUserTodos)
defineExpose({ clearUserTodos })
</script>

<template>
  <p>{{ store.state.todos.length }} todos</p>
</template>
```

The explicit mapping preserves VueFire's non-enumerable `id`. The subscription stops when this component unmounts. Place the binding in your root component if it should stay active across routes.

For private todos, use a per-user collection such as `collection(db, "users", uid, "todos")`. Access the exposed cleanup method from the parent through a template ref on the binding component. For user-specific data, call `clearUserTodos()` on sign-out and before switching accounts. Stop the copy effect first so a queued update cannot restore the previous user’s rows. Unmount the component before mounting a fresh instance for the next user. Each instance must own exactly one binding and copy effect.

To save edits, [write to Firebase](/guide/writing-data.md). For Pinia or existing Vue refs, see [binding to a target](./subscriptions-external.md).
