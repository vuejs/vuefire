---
description: Nutze in derselben Vue-App Firestore für eine gemeinsame Todo-Liste und die Realtime Database für eine Statusmeldung.
---

# Beide Firebase-Datenbanken in Vue nutzen %{#Use-both-Firebase-databases-in-Vue}%

Eine App kann Firestore für eine gemeinsame Todo-Liste und die Realtime Database für eine separate Statusmeldung verwenden. Beide SDKs nutzen dieselbe Firebase-App. Sie haben voneinander unabhängige Daten und Security Rules.

## Die Daten vorbereiten %{#Prepare-the-data}%

[Registriere VueFire](/de/guide/getting-started.md#Setup) und setze `databaseURL` in der Webkonfiguration, oder [verbinde beide Emulatoren](./prototyping.md). Gib der App Lesezugriff auf diese beiden Quellen.

| Datenbank | Pfad | Beispieldaten |
| --- | --- | --- |
| Firestore | `todos/first` | Ein Dokument, bei dem `text` auf `Buy milk` gesetzt ist |
| Realtime Database | `status` | Ein Objekt, bei dem `message` auf `Shopping today` gesetzt ist |

## Beide Quellen anzeigen %{#Display-both-sources}%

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

Ändere `status/message` und prüfe, ob sich die Meldung aktualisiert, ohne dass sich die Liste ändert. Bearbeite dann ein Todo in Firestore. Behandle [Lade- und Fehlerzustände](./loading-state.md) getrennt, damit ein fehlgeschlagener Lesevorgang für den Status keine lesbaren Todos verdeckt.

Ein Schreibvorgang in eine Datenbank aktualisiert die andere nicht. Wenn du einen einzelnen atomaren Schreibvorgang brauchst, halte die Datensätze, die sich gemeinsam ändern müssen, in derselben Datenbank.
