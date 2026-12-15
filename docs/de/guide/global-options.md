---
description: Lege Standardoptionen für Firestore- und Realtime-Database-Bindungen in der Composition API und der Options API von Vue fest.
---

# Globale Optionen für Firestore und Database %{#Firestore-and-Database-global-Options}%

Lege Standardwerte fest, bevor du Bindungen erstellst. Sie wirken sich sowohl auf die Composition API als auch auf die Options API aus. Ändere die Optionen einer einzelnen Bindung, wenn nur eine Komponente ein anderes Verhalten braucht. Halte gemeinsame Standardwerte in SSR-Apps unabhängig vom aktuellen Benutzer.

## Eigenes `serialize`/`converter` %{#Custom-serialize-converter}%

Behalte die ursprüngliche `id`, damit VueFire Datensätze identifizieren kann. Standardmäßig haben Firestore-Dokumente und Objekte der Realtime Database eine nicht aufzählbare `id`, sodass sie beim Spread des Objekts verloren geht. Für primitive Werte der Realtime Database gibt der Serializer `{ $value, id }` zurück, und ein Spread behält beide Eigenschaften.

Die Beispiele unten fügen dem zurückgegebenen Objekt direkt eine Anzeigebeschriftung hinzu, damit seine `id` erhalten bleibt.

<FirebaseExample>

```js
import { databaseDefaultSerializer, globalDatabaseOptions } from 'vuefire'

globalDatabaseOptions.serialize = (snapshot) => {
  const data = databaseDefaultSerializer(snapshot)
  if (data) data.label = data.text ?? snapshot.key
  return data
}
```

```js
import { firestoreDefaultConverter, globalFirestoreOptions } from 'vuefire'

globalFirestoreOptions.converter = {
  toFirestore: firestoreDefaultConverter.toFirestore,
  fromFirestore(snapshot, options) {
    const data = firestoreDefaultConverter.fromFirestore(snapshot, options)
    if (data) data.label = data.text ?? snapshot.id
    return data
  },
}
```

</FirebaseExample>

Die zusätzliche Beschriftung dient nur der Anzeige. Wenn du [Änderungen schreibst](./writing-data.md), schick nur die Felder, die du speichern möchtest.
