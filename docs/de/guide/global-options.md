---
description: Lege Standardoptionen für Firestore- und Realtime-Database-Bindungen in der Composition API und der Options API von Vue fest.
---

# Globale Optionen für Firestore und Database %{#Firestore-and-Database-global-Options}%

Lege Standardwerte fest, bevor du Bindungen erstellst. Sie wirken sich sowohl auf die Composition API als auch auf die Options API aus. Ändere die Optionen einer einzelnen Bindung, wenn nur eine Komponente ein anderes Verhalten braucht. Halte gemeinsame Standardwerte in SSR-Apps unabhängig vom aktuellen Benutzer.

## Eigenes `serialize`/`converter` %{#Custom-serialize-converter}%

VueFire ergänzt die Dokument-ID oder den Datenbankschlüssel standardmäßig als nicht aufzählbare `id`. Beim Kopieren per Spread entfällt diese neue Eigenschaft. Hat das gespeicherte Objekt bereits eine aufzählbare `id`, ersetzt VueFire deren Wert und Spread behält sie bei. Bei primitiven Werten der Realtime Database kopiert Spread beide Felder von `{ $value, id }`. Wähle die Felder zum Zurückschreiben explizit aus.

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

Um Snapshot-Metadaten in einer Client-App zu nutzen, füge im Firestore-Konverter ein nicht aufzählbares Feld hinzu. So bleibt es beim Kopieren mit dem Spread-Operator außen vor und der Standardkonverter bleibt unverändert.

Wenn deine Dokumente bereits `$meta` verwenden, wähle für die Metadaten einen anderen Namen. Dieses Beispiel behält ein vorhandenes Feld bei.

```js
import { collection } from 'firebase/firestore'
import { firestoreDefaultConverter, useCollection, useFirestore } from 'vuefire'

const converter = {
  toFirestore: firestoreDefaultConverter.toFirestore,
  fromFirestore(snapshot, options) {
    const data = firestoreDefaultConverter.fromFirestore(snapshot, options)
    if (data && !Object.prototype.hasOwnProperty.call(data, '$meta')) {
      Object.defineProperty(data, '$meta', {
        value: snapshot.metadata,
        configurable: true,
        enumerable: false,
      })
    }
    return data
  },
}

const source = collection(useFirestore(), 'todos').withConverter(converter)
const todos = useCollection(source)
```

Der Listener der Sammlung überspringt Änderungen, die nur Metadaten betreffen. Auch nachdem der Server einen lokalen Schreibvorgang bestätigt hat, kann `$meta.hasPendingWrites` bis zur nächsten Änderung der Dokumentdaten auf `true` bleiben.
