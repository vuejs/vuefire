---
description: Halte eine Firebase-Bindung in einer Vue-Komponente und übertrage Änderungen per Mutation in einen Vuex-Store.
---

# VueFire mit Vuex nutzen %{#Use-VueFire-with-Vuex}%

Eine VueFire-Bindung kann in einer Komponente leben, während eine Vuex-Mutation das Ergebnis speichert. Dieser Ansatz funktioniert im Strict Mode von Vuex, weil der Listener sein eigenes Ref aktualisiert und sich der Store über eine Mutation ändert.

## Den Store erstellen %{#Create-the-store}%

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

Installiere den Store mit `app.use(store)`, bevor du deine [Vue-App](/de/guide/getting-started.md#Setup) einhängst.

## Die benötigten Felder in den Store kopieren %{#Copy-the-fields-your-store-needs}%

Binde `store.state.todos` in genau einer Komponente. Andere Komponenten lesen aus dem Store. Beim Entfernen dieser einen Komponente wird die Liste für alle geleert.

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

Das explizite Mapping erhält die nicht aufzählbare `id` von VueFire. Das Abonnement endet, wenn diese Komponente ausgehängt wird. Lege die Bindung in deine Root-Komponente, wenn sie über Routen hinweg aktiv bleiben soll.

Verwende für private Aufgaben eine Sammlung pro Benutzer wie `collection(db, "users", uid, "todos")`. Greife in der Elternkomponente über eine Template-Ref auf die freigegebene Aufräummethode der Bindungskomponente zu. Rufe bei benutzerspezifischen Daten `clearUserTodos()` beim Abmelden und vor einem Kontowechsel auf. Beende zuerst den Kopiereffekt, damit eine ausstehende Aktualisierung die Daten des vorherigen Benutzers nicht wiederherstellt. Hänge die Komponente aus, bevor du für den nächsten Benutzer eine neue Instanz einhängst. Jede Instanz verwaltet genau eine Bindung und einen Kopiereffekt.

Um Änderungen zu speichern, [schreibst du in Firebase](/de/guide/writing-data.md). Für Pinia oder bestehende Vue-Refs sieh dir das [Binden an ein Ziel](./subscriptions-external.md) an.
