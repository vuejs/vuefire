---
description: Übergib ein bestehendes Vue-Ref als Ziel einer VueFire-Bindung und steuere die Lebensdauer des Abonnements in einem Pinia-Store.
---

# Firebase-Daten an ein bestehendes Ref binden %{#Bind-Firebase-data-to-an-existing-ref}%

Um ein Vue-Ref wiederzuverwenden, übergibst du es als `target` einer Bindung. VueFire aktualisiert das Ref, wenn sich die Quelle ändert. Der Listener gehört zu dem Scope, in dem du ihn erstellst.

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

## Pinia %{#Pinia}%

Erstelle eine einzige Bindung in einem [Setup Store von Pinia](https://pinia.vuejs.org/cookbook/composables.html#setup-stores), um eine Liste zwischen Komponenten zu teilen. Installiere VueFire und Pinia, bevor du den Store verwendest.

```js
import { defineStore } from 'pinia'
import { collection } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

export const useTodoStore = defineStore('todos', () => {
  const todos = useCollection(collection(useFirestore(), 'todos'))
  return { todos }
})
```

Der Store kann einzelne Komponenten überdauern. Für benutzerspezifische Daten verwendest du eine [reaktive Quelle](../guide/realtime-data.md#Switch-subscriptions), die beim Abmelden zu `null` wird, und übergibst `{ reset: true }`, damit der Store die Daten des vorherigen Benutzers nicht behält. Verwende das [Firebase SDK zum Schreiben](../guide/writing-data.md) und [warte auf ausstehende Lesevorgänge](../guide/ssr.md#Usage-outside-of-components), wenn du außerhalb einer Komponente renderst.
