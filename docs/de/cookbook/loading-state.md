---
description: Unterscheide mit den Refs pending und error in VueFire das erste Laden von einem leeren Firebase-Ergebnis oder einem fehlgeschlagenen Lesevorgang.
---

# Lade-, Leer- und Fehlerzustände %{#Loading-empty-and-error-states}%

Eine Collection beginnt mit einem leeren Array. Prüfe `pending` und `error`, bevor du entscheidest, ob du einen leeren Zustand anzeigst. Dieses Beispiel setzt voraus, dass du [VueFire registriert](/de/guide/getting-started.md#Setup) und eine Firestore-Collection namens `todos` angelegt hast.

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

[Richte zuerst die Realtime Database ein](../guide/getting-started.md#Collections-Lists), ergänze `databaseURL` in der Firebase-Konfiguration und setze in dieser Datenbank `todos/first/text` auf `Buy milk`. Für die Realtime Database ersetzt du das Script durch Folgendes und behältst das Template bei.

```vue
<script setup>
import { ref as dbRef } from 'firebase/database'
import { useDatabase, useDatabaseList } from 'vuefire'

const { data: todos, pending, error } = useDatabaseList(
  dbRef(useDatabase(), 'todos')
)
</script>
```

## Die Zustände testen %{#Test-the-states}%

1. Öffne die App mit einer leeren, lesbaren Quelle `todos`. Sobald der erste Lesevorgang abgeschlossen ist, sollte die Meldung für eine leere Liste erscheinen.
2. [Füge ein Todo hinzu](/de/guide/writing-data.md). Die Liste sollte die Meldung für eine leere Liste ersetzen.
3. Verweigere in einem [lokalen Emulator](./prototyping.md) den Lesezugriff und lade neu. Jetzt sollte die Meldung zum Zugriff erscheinen. Stelle die Regel wieder her und lade neu, um die Wiederherstellung zu testen.

Seit Version 3.3 leert VueFire die Daten, wenn die Berechtigung verweigert wird. Deshalb kommt die Fehlerprüfung vor der Prüfung auf eine leere Liste. Ein fehlgeschlagener Schreibvorgang ist etwas anderes als ein fehlgeschlagenes Abonnement. Fang ihn im Submit-Handler des Formulars ab.
