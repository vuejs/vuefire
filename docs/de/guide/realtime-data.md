---
description: Binde Firestore-Dokumente und -Collections oder Pfade der Realtime Database an Vue-Refs, wechsle Quellen und beende Listener.
---

# Echtzeitdaten %{#Realtime-Data}%

VueFire bindet eine Firebase-Quelle an ein Vue-Ref. Rufe das Composable während des Setups der Komponente auf, verwende das Ref in deinem Template und überlass VueFire die Verwaltung des Listeners. [Mit Nuxt kannst du Auto-Imports nutzen](/de/nuxt/realtime-data.md). Für Komponentenoptionen sieh dir die [Options API](./options-api-realtime-data.md) an.

| Quelle | Liste | Einzelner Datensatz |
| --- | --- | --- |
| Firestore | `useCollection()` | `useDocument()` |
| Realtime Database | `useDatabaseList()` | `useDatabaseObject()` |

## Deklarative Echtzeitdaten %{#Declarative-realtime-data}%

Beginne mit dem [Setup für Vue](./getting-started.md). Diese Beispiele verwenden dieselbe `todos`-Liste. Mit den Symbolen über dem Code wechselst du die Datenbank. Die übrigen Snippets setzen voraus, dass du das passende `db` und die SDK-Imports im Scope hast.

<FirebaseExample>

```vue
<script setup>
import { ref as dbRef } from 'firebase/database'
import { useDatabase, useDatabaseList, useDatabaseObject } from 'vuefire'

const db = useDatabase()
const todos = useDatabaseList(dbRef(db, 'todos'))
const first = useDatabaseObject(dbRef(db, 'todos/first'))
</script>

<template>
  <p>{{ todos.length }} todos</p>
  <p v-if="first">{{ first.text }}</p>
</template>
```

```vue
<script setup>
import { collection, doc } from 'firebase/firestore'
import { useCollection, useDocument, useFirestore } from 'vuefire'

const db = useFirestore()
const todos = useCollection(collection(db, 'todos'))
const first = useDocument(doc(db, 'todos', 'first'))
</script>

<template>
  <p>{{ todos.length }} todos</p>
  <p v-if="first">{{ first.text }}</p>
</template>
```

</FirebaseExample>

Hier ist `first` ein fester Schlüssel bzw. eine feste Dokument-ID, unabhängig von der Reihenfolge der Liste. Behandle die zurückgegebenen Daten als schreibgeschützt. Verwende [Abfragen](./querying.md), um Daten zu sortieren oder zu filtern, und [Schreibvorgänge mit Firebase](./writing-data.md), um Änderungen zu speichern.

### Firestore-Datenbank auswählen %{#Choose-a-Firestore-database}%

`useFirestore()` gibt die Datenbank `(default)` der mit VueFire eingerichteten Firebase-App zurück. Ein String wählt die App aus. So liefert `useFirestore('shop')` die Standarddatenbank der App `shop`.

<!-- next -->
Auf `main` (noch nicht veröffentlicht, für VueFire 3.5 geplant) kannst du mit `databaseId` eine benannte Datenbank auswählen.

Verwende für benannte Datenbanken `firebase@9.23.0` oder höher. Wenn du den Firestore-Emulator verwendest, rufe vor dem ersten Lese- oder Schreibzugriff für jede Datenbankinstanz `connectFirestoreEmulator()` auf.

VueFire hydratisiert benannte Datenbanken getrennt. Innerhalb einer SSR-Anfrage teilen sich die Standarddatenbanken verschiedener Firebase-Apps `state.f`. Lesen zwei Apps denselben Pfad, gib jeder Bindung einen eigenen `ssrKey`, damit sie den richtigen Wert erhält. Verwende auf dem Server und im Browser dieselben Schlüssel.

Wenn du die Ergebnisse von `usePendingPromises()` in eine `Map` übernimmst, brauchst du auch bei benannten Datenbanken unterschiedliche Schlüssel. Sonst verwenden beide Sammlungen unten den Schlüssel `todos` und der zweite Eintrag überschreibt den ersten.

```js
const db = useFirestore()
const archive = useFirestore({ databaseId: 'archive' })
const todos = useCollection(collection(db, 'todos'), {
  ssrKey: 'todos:current',
})
const archivedTodos = useCollection(collection(archive, 'todos'), {
  ssrKey: 'todos:archive',
})
```

Wenn du bereits eine Firebase-App namens `shop` initialisiert hast, erhältst du deren Datenbank `archive` mit `useFirestore({ appName: 'shop', databaseId: 'archive' })`.

Wenn du SSR verwendest, stelle Server- und Browser-Bundle gemeinsam bereit. Sobald eine Seite eine benannte Datenbank verwendet, laden ältere VueFire-Clients die Firestore-Daten erneut, auch die der Standarddatenbank.

Bei manueller SSR kannst du die Standarddatenbank vor der Serialisierung mit `Object.keys(state.f)` filtern. Wenn ältere Clients die Seite noch laden können, übergib danach `state.databases ? { ...state, f: {} } : state` an `devalue`. So bleibt der Cache für ältere Clients leer. Das Nuxt-Modul auf `main` übernimmt diesen Schritt für dich.
<!-- end -->

<!-- next -->
### Dokumente über ihre ID ansprechen %{#Look-up-documents-by-ID}%

Auf `main` (noch nicht veröffentlicht, für VueFire 3.5 geplant) bindet `useCollectionMap()` eine Firestore-Sammlung oder -Abfrage als Objekt, dessen Schlüssel die Dokument-IDs sind. Verwende es, wenn dein Code Dokumente über ihre ID nachschlägt.

```vue
<script setup>
import { collection } from 'firebase/firestore'
import { useCollectionMap, useFirestore } from 'vuefire'

const todos = useCollectionMap(collection(useFirestore(), 'todos'))
</script>

<template>
  <p v-if="todos.first">{{ todos.first.text }}</p>
  <ul>
    <li v-for="(todo, id) in todos" :key="id">{{ todo.text }}</li>
  </ul>
</template>
```

Es nimmt dieselben Optionen wie `useCollection()` an und hat dieselben Eigenschaften `pending`, `error`, `promise` und `stop`, wobei `promise` das Objekt liefert. Werden Dokumente hinzugefügt, geändert oder entfernt, erzeugt VueFire ein neues Objekt. Wirft der Converter der Collection eine Exception, setzt die Bindung `error` und wird nicht mehr aktualisiert.

Eine fehlende ID ergibt `undefined`. Prüfe deshalb, ob ein Dokument vorhanden ist, bevor du seine Felder liest. Das Objekt hat keinen Prototyp. Eine ID wie `constructor` trifft nie auf ein eingebautes Element, und Methoden wie `todos.hasOwnProperty()` gibt es nicht. Mit `id in todos` prüfst du, ob ein Dokument vorhanden ist.

JavaScript führt Array-Indizes wie `42` zuerst in numerischer Reihenfolge auf. Andere IDs wie `01` folgen der Abfragereihenfolge. Verwende `useCollection()`, wenn die Reihenfolge wichtig ist.

Eine Collection-Group-Abfrage kann mehrere Dokumente mit derselben ID liefern. Das Objekt behält nur das letzte in der Reihenfolge der Abfrage, und VueFire warnt während der Entwicklung davor. Mit `useCollection()` behältst du alle.

Gib Abfragen bei SSR wie bei `useCollection()` einen `ssrKey`. Beide Composables können auf einer Seite dieselbe Quelle binden. In den Ergebnissen von `usePendingPromises()` enden die Schlüssel dieser Objekte auf `//map`. Verwende für eigene `ssrKey`-Werte keine Endung `//map`, um Kollisionen zu vermeiden. Nutze für ein eigenes `target` ein `shallowRef()`, damit Vue IDs wie `__v_raw` unverändert lässt.
<!-- end -->

### Abonnements wechseln %{#Switch-subscriptions}%

Übergib einen Getter, ein Computed Ref oder ein `shallowRef`, wenn sich die Quelle ändern kann. Gib `null` zurück, solange keine Quelle verfügbar ist. Du kannst zum Beispiel die [Authentifizierung aktivieren](./auth.md) und auf die Kontakte des angemeldeten Benutzers hören.

<FirebaseExample>

```js
import { useCurrentUser } from 'vuefire'

const user = useCurrentUser()
const contacts = useDatabaseList(
  () =>
    user.value ? dbRef(db, 'users/' + user.value.uid + '/contacts') : null,
  // die Kontakte des vorherigen Benutzers leeren, wenn sich die Quelle ändert
  { reset: true }
)
```

```js
import { useCurrentUser } from 'vuefire'

const user = useCurrentUser()
const contacts = useCollection(
  () =>
    user.value ? collection(db, 'users', user.value.uid, 'contacts') : null,
  // die Kontakte des vorherigen Benutzers leeren, wenn sich die Quelle ändert
  { reset: true }
)
```

</FirebaseExample>

Wenn sich der Benutzer ändert, beendet VueFire den vorherigen Listener. Standardmässig behalten die Daten ihren letzten Wert, bis die neue Quelle geladen ist, selbst wenn die Quelle zu `null` wird. Die Option `reset: true` leert sie sofort, sodass die Daten des vorherigen Benutzers nach dem Abmelden nicht auf dem Bildschirm bleiben. Schütze die zugrunde liegenden Datensätze mit Firebase Security Rules.

### Status des Abonnements %{#Subscription-state}%

Destrukturiere die Bindung, um auf den anfänglichen Ladezustand, Fehler und das Promise für den aktuellen Lesevorgang zuzugreifen.

```js
const { data: todos, pending, error, promise } = useCollection(
  collection(db, 'todos')
)
```

Verwende `pending` und `error` im Template, bevor du eine leere Liste anzeigst. In JavaScript wartest du mit `await` auf `promise.value`, um das aktuelle Ergebnis zu erhalten. Diese zusätzlichen Eigenschaften sind nicht aufzählbar, destrukturiere sie also über ihren Namen. Ein Spread wie `{ ...todos }` lässt sie weg.

**Ab VueFire 3.4** wartet VueFire auf dem Client nach `permission-denied` oder `unauthenticated` auf die Bestätigung des Servers, bevor es beim erneuten Binden desselben Dokuments oder derselben Abfrage in derselben Firestore-Instanz Daten anzeigt. Offline bleibt dieses Abonnement ausstehend und ein Abruf mit `once: true` schlägt fehl. Andere Quellen können den Cache weiterhin nutzen. VueFire merkt sich die Ablehnung nur im Arbeitsspeicher und lässt den Firestore-Cache unverändert. VueFire vergleicht Dokumentpfade und nutzt für Abfragen `queryEqual()`. Datenkonverter spielen dabei keine Rolle.

Das gilt für direkte Bindungen, sobald VueFire den Fehler erhält. In anderen Dokumenten aufgelöste Verweise und Werte, die deine App selbst behält, sind davon ausgenommen. Mit `reset: true` löschst du den vorherigen Wert beim Quellenwechsel.

### Daten einmalig abrufen %{#Fetching-data-once}%

Um Daten nur _einmal_ abzurufen, übergib die Option [`once`](/api/vuefire/interfaces/UseDocumentOptions.html#once). Sie beendet das Abonnement automatisch, sobald das Dokument oder die Collection vollständig abgerufen ist:

<FirebaseExample>

```ts{5,8}
import { useDatabaseList, useDatabaseObject } from 'vuefire'
import { ref as dbRef } from 'firebase/database'

const todos = useDatabaseList(dbRef(db, 'todos'), {
  once: true,
})
const someTodo = useDatabaseObject(dbRef(db, 'todos/someId'), {
  once: true,
})
```

```ts{5,8}
import { useCollection, useDocument } from 'vuefire'
import { collection, doc } from 'firebase/firestore'

const todos = useCollection(collection(db, 'todos'), {
  once: true,
})
const someTodo = useDocument(doc(collection(db, 'todos'), 'someId'), {
  once: true,
})
```

</FirebaseExample>

## Subcollections (nur Firestore) %{#Subcollections-Firestore-only-}%

Wenn du ein Dokument liest, sind seine Subcollections nicht dabei. Um alle Tickets mit ihren Kommentaren anzuzeigen, bindest du `tickets` in der Elternkomponente und gibst jedem Ticket eine Kindkomponente, die ihre eigene Subcollection `comments` bindet.

```vue
<!-- TicketList.vue -->
<script setup>
import { collection } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'
import TicketComments from './TicketComments.vue'

const db = useFirestore()
const tickets = useCollection(collection(db, 'tickets'))
</script>

<template>
  <ul>
    <li v-for="ticket in tickets" :key="ticket.id">
      {{ ticket.title }}
      <TicketComments :ticket-id="ticket.id" />
    </li>
  </ul>
</template>
```

```vue
<!-- TicketComments.vue -->
<script setup>
import { collection } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

const props = defineProps({ ticketId: { type: String, required: true } })

const db = useFirestore()
const comments = useCollection(() =>
  collection(db, 'tickets', props.ticketId, 'comments')
)
</script>

<template>
  <ul>
    <li v-for="comment in comments" :key="comment.id">{{ comment.text }}</li>
  </ul>
</template>
```

Jede Kindkomponente öffnet ihren eigenen Listener und beendet ihn, wenn sie ausgehängt wird. Bei vielen Tickets renderst du `TicketComments` nur dort, wo die Kommentare sichtbar sind, zum Beispiel hinter einem `v-if`.

Erhalte bei manuellem [SSR](./ssr.md) die nicht aufzählbare `id` beim Serialisieren und Wiederherstellen der Daten. `TicketComments` benötigt `ticket.id` während der Hydration. `nuxt-vuefire` übernimmt das automatisch.

Brauchst du alle Kommentare auf einmal, liest eine [Collection-Group-Abfrage](https://firebase.google.com/docs/firestore/query-data/queries#collection-group-query) alle Collections mit dem Namen `comments`:

```js
import { collectionGroup } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

const db = useFirestore()
const allComments = useCollection(collectionGroup(db, 'comments'), {
  ssrKey: 'all-comments',
})
```

Die Ergebnisse enthalten die Ticket-ID nicht. Speichere sie in jedem Kommentar, oder behalte die [`ref` des Dokuments](#Document-s-ref-Firestore-only-) und lies `comment.ref?.parent.parent?.id`. Deine Security Rules müssen die Abfrage mit einem Block `match /{path=**}/comments/{commentId}` erlauben, und zum Filtern oder Sortieren braucht sie einen Collection-Group-Index. Nur bei Pfaden wie `tickets/{ticketId}/comments/{commentId}` ist die übergeordnete ID eine Ticket-ID. Kommentare auf der obersten Ebene haben kein übergeordnetes Dokument.

## Ergänzungen von VueFire %{#VueFire-additions}%

VueFire fügt dem Daten-Snapshot einige Eigenschaften hinzu, damit du einfacher damit arbeiten kannst.

### Die `id` eines Dokuments %{#Document-s-id}%

VueFire ergänzt die Dokument-ID oder den Datenbankschlüssel standardmässig als nicht aufzählbare `id`. Beim Kopieren per Spread entfällt diese neue Eigenschaft. Hat das gespeicherte Objekt bereits eine aufzählbare `id`, ersetzt VueFire deren Wert und Spread behält sie bei. Bei primitiven Werten der Realtime Database kopiert Spread beide Felder von `{ $value, id }`. Wähle die Felder zum Zurückschreiben explizit aus.

<FirebaseExample>

```js
this.user.id // -KguCoSMemQZw3JD6EPh
// die id ist nicht aufzählbar
Object.keys(this.user).includes('id') // false

// ursprünglich stammt sie aus dem Attribut `key`
dbRef(db, 'users/-KguCoSMemQZw3JD6EPh').key // '-KguCoSMemQZw3JD6EPh'
// Mehr unter https://firebase.google.com/docs/reference/js/database.datasnapshot.md#datasnapshotkey
```

```js
this.user.id // jORwjIykFn1NmkdzTkhU
// die id ist nicht aufzählbar
Object.keys(this.user).includes('id') // false

// ursprünglich stammt sie aus dem Attribut `id`
doc(collection(db, 'users'), 'jORwjIykFn1NmkdzTkhU').id // 'jORwjIykFn1NmkdzTkhU'
// Mehr unter https://firebase.google.com/docs/reference/js/firestore_.documentreference.md#documentreferenceid
```

</FirebaseExample>

Dieses Verhalten kannst du über die [Option `serialize`/`converter`](./global-options.md#Custom-serialize-converter) anpassen. Beachte, dass du in beiden Fällen **die Eigenschaft `id` beibehalten musst, damit VueFire korrekt funktioniert**.

### Die `ref` eines Dokuments (nur Firestore) %{#Document-s-ref-Firestore-only-}%

Um ein Dokument zu ändern oder zu löschen, reicht meistens seine `id`:

```js
updateDoc(doc(db, 'todos', todo.id), { done: true })
```

Kennt dein Code die Collection nicht, zum Beispiel bei Ergebnissen einer Collection-Group-Abfrage, ergänzt du die Referenz in einem Converter:

```ts
import {
  collection,
  type DocumentReference,
  type FirestoreDataConverter,
  updateDoc,
} from 'firebase/firestore'
import { markRaw } from 'vue'
import { useCollection, useFirestore } from 'vuefire'

interface Todo {
  text: string
  done: boolean
  readonly id: string
  readonly ref?: DocumentReference
}

const converter: FirestoreDataConverter<Todo> = {
  toFirestore: (todo) => todo,
  fromFirestore(snapshot, options) {
    // nicht aufzählbar, wie die `id`, die VueFire standardmässig ergänzt
    return Object.defineProperties(snapshot.data(options), {
      id: { value: snapshot.id },
      ref: { value: markRaw(snapshot.ref) },
    }) as Todo
  },
}

const source = collection(useFirestore(), 'todos').withConverter(converter)
const todos = useCollection(source)

async function complete(todo: Todo) {
  if (!todo.ref) return false
  await updateDoc(todo.ref, { done: true })
  return true
}
```

- Behalte `markRaw()` bei. Ohne diesen Aufruf wirft das Lesen von `todo.ref` aus einem Binding einen `TypeError`.
- Lass die Eigenschaft nicht aufzählbar. Eine aufzählbare Referenz behandelt VueFire als [verschachtelte Referenz](#References-Firestore-only-), und ein Schreibvorgang würde sie im Dokument speichern. Beim Kopieren per Spread wie `{ ...todo }` entfällt `ref`.
- Haben deine Dokumente schon ein Feld `ref`, wähle einen anderen Namen.
- `withConverter()` gilt für die Dokumente dieser Quelle. Verschachtelte Referenzen ohne eigenen Converter verwenden den [globalen Converter](./global-options.md#Custom-serialize-converter). Setze also `globalFirestoreOptions.converter`, damit auch sie eine `ref` bekommen.
- Mit [SSR](./ssr.md) gibt es `ref` auf dem Server, sie wird aber nicht serialisiert. Nach der Hydration bleibt `todo.ref` `undefined`, bis der Client die Daten erhalten hat, obwohl `pending` `false` ist. Prüfe `todo.ref` im Event-Handler und bitte bei `false` als Rückgabewert von `complete()` um einen erneuten Versuch. Lass `ref` im gerenderten Template weg.

### GeoPoints (nur Firestore) %{#GeoPoints-Firestore-only-}%

VueFire erhält Firestore-Instanzen vom Typ [GeoPoint](https://firebase.google.com/docs/reference/js/firestore_.geopoint). Hat ein Dokument ein Feld `location`, liest du nach dem Laden des Dokuments `city.value.location.latitude` und `city.value.location.longitude`.

### Timestamps (nur Firestore) %{#Timestamps-Firestore-only-}%

Mit `event.value.date.toDate()` wandelst du einen Firestore-[Timestamp](https://firebase.google.com/docs/reference/js/firestore_.timestamp) in ein JavaScript-Date um. Prüfe vorher, ob Dokument und Feld existieren. VueFire schätzt ausstehende Server-Timestamps standardmässig (`snapshotOptions: { serverTimestamps: 'estimate' }`). Sie können `null` sein, wenn du `snapshotOptions` änderst oder einen Converter verwendest, der die Snapshot-Optionen ignoriert. Unter [Timestamps schreiben](./writing-data.md#Server-timestamps) findest du beide Datenbanken.

### Referenzen (nur Firestore) %{#References-Firestore-only-}%

In Firestore kannst du [verschachtelte Referenzen](https://firebase.google.com/docs/firestore/manage-data/structure-data) speichern. Stell sie dir als Zeiger auf Dokumente innerhalb eines Dokuments vor. VueFire bindet Referenzen in Collections und Dokumenten automatisch. Das funktioniert auch für verschachtelte Referenzen (Referenzen innerhalb gebundener Referenzen). Standardmässig hört VueFire auf dieser Ebene auf (2 Verschachtelungsebenen), aber mit `maxRefDepth` kannst du das ändern.

Angenommen, es gibt _Benutzer_ mit _Dokumenten_, die von anderen _Benutzern_ angesehen werden. Das könnte **users/1** sein:

```js
{
  name: 'Claire',
  documents: [
    // Das Dokument ist woanders gespeichert. Hier halten wir nur eine Referenz
    doc(collection(db, 'documents'), 'gift-list'),
  ],
}
```

Im Beispiel oben ist `documents` ein Array von Referenzen. Sehen wir uns das Dokument mit der Kennung `gift-list` an:

```js
{
  content: '...',
  sharedWith: [
    doc(collection(db, 'users'), '2'),
    doc(collection(db, 'users'), '3'),
  ]
}
```

`sharedWith` ist ebenfalls ein Array von Referenzen, aber diese Referenzen sind Benutzer. Benutzer enthalten wiederum Referenzen auf Dokumente. Würden wir jede verschachtelte Referenz automatisch binden, könnten wir also bei einer Bindung landen, die unendlich viel Speicher verbraucht. Wenn wir `users/1` mit VueFire binden, erhalten wir standardmässig Folgendes:

```js
{
  name: 'Claire',
  documents: [
    {
      content: '...',
      sharedWith: [
        {
          name: 'Chris',
          documents: [
            'documents/chris-todo-list',
          ]
        },
        {
          name: 'Leon',
          documents: [
            'documents/leon-todo-list',
            'documents/leon-book',
          ],
        },
      ],
    },
  ],
}
```

`documents.sharedWith.documents` werden zu Arrays von Strings. Diese Strings sind eigentlich _Pfade_, die du an `doc()` übergeben kannst, etwa `doc(db, 'documents/leon-book')`, um die eigentliche Referenz auf das Dokument zu erhalten. Da es sich um einen String statt um eine Referenz handelt, kannst du ein mit VueFire gebundenes Dokument als reinen Text anzeigen.

Du kannst dieses Verhalten mit der [Option `maxRefDepth`](/api/vuefire/interfaces/UseDocumentOptions.html#maxRefDepth) anpassen:

```js
// den Standardwert 2 für maxRefDepth überschreiben
useDocument(doc(db, 'users/1'), { maxRefDepth: 1 })
```

Mehr über das [Schreiben von Referenzen in die Datenbank](./writing-data.md#References) erfährst du im Abschnitt [Daten schreiben](./writing-data.md).

<!-- next -->
Auf `main` (noch nicht veröffentlicht, für VueFire 3.5 geplant) kannst du mit `waitForRefs: true` ein Dokument erst anzeigen, wenn seine Referenzen geladen sind.

Standardmässig erscheint ein Dokument, sobald es eintrifft. Anstelle der Referenzen, die noch laden, stehen dann ihre Pfade. Mit `waitForRefs` erscheinen diese Pfade nicht mehr zwischendurch:

```js
useDocument(doc(db, 'users/1'), { waitForRefs: true })
```

- Beim ersten Laden bleibt der Ref von `useDocument()` `undefined`, bis das Dokument und seine Referenzen da sind. So lange bleibt `pending` auf `true`.
- Wechselst du zu einem anderen Dokument oder kommt durch eine Änderung eine Referenz hinzu oder wird ersetzt, behält der Ref den bisherigen Stand, bis der neue vollständig ist. Bei einer Änderung am selben Dokument bleibt `pending` auf `false`. Mit `reset: true` leerst du den Ref beim Wechsel des Dokuments sofort.
- Nach dem serverseitigen Rendering bleiben die hydrierten Daten sichtbar, bis die Referenzen im Browser erneut geladen sind.

Schlägt das erste Lesen oder Konvertieren einer Referenz fehl, kann das Dokument trotzdem mit dem Pfad der Referenz geladen werden. Eine Referenz auf ein fehlendes Dokument wird zu `null`. Schlägt das Lesen oder Konvertieren später fehl, behält die Referenz ihren letzten Wert. Wird jedoch der Zugriff verweigert oder wartet das referenzierte Dokument gerade auf eigene Referenzen, ersetzt VueFire den Wert durch den Pfad. Wird der Zugriff verweigert, wird ein wartendes übergeordnetes Dokument zu `null`, bis der neue Stand vollständig ist. Verwirft VueFire eine laufende Aktualisierung aus einem anderen Grund, leert es das wartende Dokument nur, wenn der bisherige Stand am betroffenen Pfad ein Objekt enthält.

Wie gewohnt wird bei einem Fehler sofort `error` gesetzt und ein noch offenes `promise` abgelehnt. Dann wird `pending` zu `false`, auch wenn andere Referenzen noch laden.

Entfernt oder ersetzt der neue Stand eine Referenz, beendet VueFire die Überwachung der alten Referenz sofort. Wird der Zugriff danach entzogen, können ihre Daten sichtbar bleiben, bis der neue Stand geladen ist.

Referenzen tiefer als `maxRefDepth` bleiben Pfade. Die Option gilt für `useDocument()` und für `$firestoreBind()` mit einem Dokument. An Collections ändert sie nichts, diese warten beim ersten Laden über `wait`. Für alle Dokumente schaltest du sie mit `globalFirestoreOptions.waitForRefs = true` ein.
<!-- end -->

### Primitive Werte (nur Database) %{#Primitive-values-Database-only-}%

In der Realtime Database kannst du primitive Werte wie Strings, Zahlen, Booleans usw. _pushen_. Wenn du `useDatabaseList()` auf einer Datenbankreferenz mit primitiven Werten aufrufst, **erhältst du einen etwas anderen Wert**. Statt eines Arrays von Werten bekommst du ein Array von Objekten **mit den Eigenschaften `$value` und `id`**. Das liegt daran, dass VueFire den Schlüssel jedes Werts verfolgen muss, um Werte hinzuzufügen, zu aktualisieren oder zu entfernen.

```js
import { ref as databaseRef, push } from 'firebase/database'

const numbersRef = databaseRef(db, 'numbers')
// ein paar Zahlen hinzufügen
push(numbersRef, 24)
push(numbersRef, 7)
push(numbersRef, 10)

const numberList = useDatabaseList(numbersRef)
// [{ $value: 24, id: '...' }, { $value: 7, id: '...' }, { $value: 10, id: '...' }]
// Achtung: Die Reihenfolge kann abweichen
```

## TypeScript %{#TypeScript}%

Um einen Typ festzulegen, übergibst du beim Aufruf der verschiedenen Composables einfach einen generischen Typ:

<FirebaseExample>

```ts
const contacts = useDatabaseList<Contact>(dbRef(db, 'contacts'))
const settings = useDatabaseObject<Settings>(dbRef(db, 'settings/someId'))
```

```ts
const contacts = useCollection<Contact>(collection(db, 'contacts'))
const settings = useDocument<Settings>(
  doc(collection(db, 'settings'), 'someId')
)
```

</FirebaseExample>

Typannotationen helfen nur zur Kompilierzeit. Verwende `withConverter()`, um Felder beim Lesen von Firestore-Dokumenten zu prüfen.

### Firestore `.withConverter()` %{#Firestore-withConverter-}%

<!-- stable -->

In VueFire 3.4 (stabil) kann eine Exception im Converter einer Live-Collection den ersten Snapshot unterbrechen und die Bindung im Zustand `pending` hängen lassen.

<!-- end -->

<!-- next -->

Wirf im Converter einer Live-Collection keine Exceptions. Auf `main` (noch nicht veröffentlicht, für VueFire 3.5 geplant) setzt eine Exception `error` und stoppt die Bindung. Ein einziges ungültiges Dokument beendet so die Aktualisierung der ganzen Collection.

<!-- end -->

Dieses Beispiel zeigt `Untitled todo` bei fehlendem oder ungültigem Text an und behandelt nur den Boolean `true` als erledigt. Diese Standardwerte gelten für die angezeigten Daten. Das gespeicherte Dokument ändern sie nicht.

```ts
import { collection, type FirestoreDataConverter } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

interface Todo {
  readonly id: string
  text: string
  done: boolean
}

const converter: FirestoreDataConverter<Todo> = {
  toFirestore: ({ id, ...fields }) => fields,
  fromFirestore(snapshot, options) {
    const data = snapshot.data(options)
    const todo = {
      id: snapshot.id,
      text: typeof data.text === 'string' ? data.text : 'Untitled todo',
      done: data.done === true,
    }
    // Die Dokument-ID nicht aufzählbar halten, wie es VueFire standardmässig tut.
    return Object.defineProperty(todo, 'id', { enumerable: false, writable: false })
  },
}

const source = collection(useFirestore(), 'todos').withConverter(converter)
const todos = useCollection(source)
```

Gib für [SSR](./ssr.md) einfache, serialisierbare Daten zurück. Seit VueFire 3.3 behalten verschachtelte Klasseninstanzen ihre Methoden, aber VueFire folgt keinen Dokumentreferenzen darin. Die Realtime Database verwendet stattdessen einen [Serializer](./global-options.md).
