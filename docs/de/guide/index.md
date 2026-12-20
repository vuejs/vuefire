---
description: Wähle ein Setup für Vue oder Nuxt und erfahre, wie VueFire Firebase-Daten, angemeldete Benutzer und Datei-Uploads reaktiv hält.
---

# Einführung %{#Introduction}%

VueFire verbindet Firebase mit dem Reaktivitätssystem von Vue. Starte mit dem [Vue-Leitfaden](./getting-started.md) oder dem [Nuxt-Leitfaden](/de/nuxt/getting-started.md), um eine Liste von Todos in deiner App anzuzeigen.

Du aktualisierst eine bestehende App? Sieh dir die [Änderungen in VueFire 3.4](./upgrading.md) oder die [Checkliste für Nuxt VueFire 1.3](/de/nuxt/upgrading.md) an.

## Warum VueFire %{#Why-VueFire}%

Mit dem Firebase JS SDK kannst du Änderungen in Cloud Firestore oder der Realtime Database abonnieren. In einer Vue-Komponente musst du die Ergebnisse in einem Ref speichern und den Listener beenden, wenn die Komponente ausgehängt wird.

Hier ist eine einfache Liste mit dem modularen Firebase SDK. Beide Beispiele setzen voraus, dass du Firebase in `firebase.js` [initialisiert](./getting-started.md#Setup) hast. Mit den Schaltflächen über jedem Beispiel wechselst du zwischen den Datenbanken.

<FirebaseExample id="original">

```vue
<script setup>
import { onUnmounted, ref } from 'vue'
import { getDatabase, onValue, ref as dbRef } from 'firebase/database'
import { firebaseApp } from './firebase'

const todos = ref([])
const source = dbRef(getDatabase(firebaseApp), 'todos')
const unsubscribe = onValue(source, (snapshot) => {
  const items = []
  snapshot.forEach((child) => {
    items.push({ ...child.val(), id: child.key })
  })
  todos.value = items
})

onUnmounted(unsubscribe)
</script>
```

```vue
<script setup>
import { onUnmounted, ref } from 'vue'
import { collection, getFirestore, onSnapshot } from 'firebase/firestore'
import { firebaseApp } from './firebase'

const todos = ref([])
const source = collection(getFirestore(firebaseApp), 'todos')
const unsubscribe = onSnapshot(source, (snapshot) => {
  todos.value = snapshot.docs.map((doc) => ({ ...doc.data(), id: doc.id }))
})

onUnmounted(unsubscribe)
</script>
```

</FirebaseExample>

Wenn VueFire registriert ist, übergibst du dieselbe Quelle an ein Composable. VueFire erstellt das Ref, hält die Liste synchron und beendet das Abonnement, wenn die Komponente ausgehängt wird.

<FirebaseExample id="getting-started">

```vue
<script setup>
import { ref as dbRef } from 'firebase/database'
import { useDatabase, useDatabaseList } from 'vuefire'

const todos = useDatabaseList(dbRef(useDatabase(), 'todos'))
</script>
```

```vue
<script setup>
import { collection } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

const todos = useCollection(collection(useFirestore(), 'todos'))
</script>
```

</FirebaseExample>

Verwende `todos` direkt in deinem Template. Die Beispiele oben abonnieren eine feste Datenbankreferenz. Wenn du einer Variablen, die diese Referenz enthält, einen neuen Wert zuweist, wechselt das Abonnement nicht.

Damit das Abonnement wechselt, wenn sich die Quelle ändert, übergibst du dem Composable einen Getter, ein Computed Ref oder ein `shallowRef`. VueFire kann ausserdem [verschachtelten Firestore-Referenzen](./realtime-data.md#References-Firestore-only-) folgen.

[Baue deine erste Liste mit Vue](./getting-started.md) oder [richte Nuxt VueFire ein](/de/nuxt/getting-started.md).
