---
description: Rendere Firebase-Daten in Vue auf dem Server, warte auf ausstehende Bindungen und hydriere den Client mit dem Anfangszustand.
---

# Serverseitiges Rendering (SSR) %{#Server-Side-Rendering-SSR-}%

::: tip Tipp
Du nutzt Nuxt? Der [SSR-Leitfaden für Nuxt](/de/nuxt/ssr.md) behandelt automatische Hydration, Schlüssel für Abfragen und Seiten für angemeldete Benutzer. Die manuelle Integration unten ist für andere Vue-Setups gedacht.
:::

## Request-Isolation in VueFire 3.3 %{#Request-isolation-in-VueFire-3-3}%

Erstelle für jeden Request eine eigene Vue-App. Eine Firebase-App kann geteilt werden, aber jede Vue-App besitzt ihre eigenen ausstehenden Lesevorgänge, ihren Anfangszustand und ihren aktuellen Benutzer. Installiere VueFire, bevor du Bindungen registrierst. Halte Request-Daten aus Refs auf Modulebene heraus.

Rufe bei manuellen Integrationen vor dem Rendern `useSSRInitialState(undefined, firebaseApp, app)` auf. Serialisiere den befüllten Zustand mit dem sicheren Serializer deines Frameworks. Übergib auf dem Client den wiederhergestellten Zustand vor dem Einhängen an `useSSRInitialState(state, firebaseApp, app)`. Für Bindungen in Komponenten registriert VueFire den Prefetch-Hook. Bei anderen Bindungen musst du [auf ausstehende Lesevorgänge warten](#Usage-outside-of-components).

## SSR mit Vitesse %{#SSR-with-Vitesse}%

Vue wartet beim serverseitigen Rendering auf die Bindungen von Komponenten. Beide Beispiele lesen ein Quiz-Dokument und lassen VueFire den Prefetch-Hook registrieren.

<FirebaseExample>

```vue
<script setup>
import { ref as dbRef } from 'firebase/database'
import { useDatabaseObject, useDatabase } from 'vuefire'

const db = useDatabase()
const quizId = 'first'
const quizResults = useDatabaseObject(dbRef(db, 'quizzes/' + quizId))
</script>
```

```vue
<script setup>
import { doc } from 'firebase/firestore'
import { useDocument, useFirestore } from 'vuefire'

const db = useFirestore()
const quizId = 'first'
const quizResults = useDocument(doc(db, 'quizzes', quizId))
</script>
```

</FirebaseExample>

Du musst die Daten nur escapen, zum Client serialisieren und die Hydration des Zustands übernehmen. Wie das geht, hängt davon ab, womit du SSR umsetzt, es sollte aber ähnlich aussehen wie dieses Beispiel mit dem [Vitesse-Template](https://github.com/antfu/vitesse):

Lege eine Datei `src/modules/vuefire.ts` (oder `.js`) an:

```ts
// src/modules/vuefire.ts
import { initializeApp } from 'firebase/app'
import { VueFire, useSSRInitialState } from 'vuefire'
import type { UserModule } from '~/types'

export const install: UserModule = ({ isClient, initialState, app }) => {
  const firebaseApp = initializeApp({
    // deine Konfiguration
  })

  app.use(VueFire, { firebaseApp })

  if (isClient) {
    // den Anfangszustand auf dem Client wiederverwenden
    useSSRInitialState(initialState.vuefire, firebaseApp, app)
  } else {
    // auf dem Server sorgen wir dafür, dass alle Daten in diesem Objekt landen
    initialState.vuefire = useSSRInitialState(
      // `useSSRInitialState` erstellt das Anfangsobjekt für uns
      undefined,
      firebaseApp,
      app,
    )
  }
}
```

VueFire verwendet die aktuelle Vue-App im Setup einer Komponente und innerhalb von `app.runWithContext()`. Außerhalb dieser Kontexte übergibst du die Vue-App des Requests an `useSSRInitialState(state, firebaseApp, app)` und `await usePendingPromises(firebaseApp, app)`. Bestehende Aufrufe, die nur die Firebase-App übergeben, funktionieren in Laufzeitumgebungen mit `WeakRef` weiterhin, solange VueFire nur einmal installiert ist. Sobald sich auf dem Server mehrere Vue-Apps diese Firebase-App teilen, verlangt VueFire eine explizite App oder einen Vue-Kontext, damit sich Requests nicht vermischen. Im Browser verwenden diese Aufrufe die zuletzt installierte App.

Beachte, dass vite-ssg (das Vitesse verwendet) den Zustand standardmäßig mit `JSON.stringify()` serialisiert. Das ist schneller, unterstützt aber keine Firestore-Werttypen wie `Timestamp`, `GeoPoint`, `Bytes`, `VectorValue` und die BSON-Werte aus Firebase 13 und macht deine Anwendung außerdem für einige Angriffe anfällig, **wenn deine Daten von Benutzern stammen**. Mit einer eigenen Funktion `transformState` kannst du das lösen:

```ts{6-9,18-22}
// src/main.ts
// https://github.com/Rich-Harris/devalue#usage
import * as devalue from 'devalue'
import { ViteSSG } from 'vite-ssg'
import App from './App.vue'
import {
  devalueCustomParsers,
  devalueCustomStringifiers,
} from 'vuefire'

export const createApp = ViteSSG(
  App,
  { routes },
  ({ app, router, initialState }) => {
    // ...
  },
  {
    transformState(state) {
      return import.meta.env.SSR
        ? devalue.stringify(state, devalueCustomStringifiers)
        : devalue.parse(state, devalueCustomParsers)
    },
  }
)
```

::: tip Tipp
In Nuxt-Projekten übernimmt das [Plugin `nuxt-vuefire`](../nuxt/ssr.md) das von Haus aus.
:::

Websicherheit ist ein weites Feld, das wir hier nicht abdecken können. Wir empfehlen dir diese Quellen, um tiefer einzusteigen:

- [Serialisierung des Zustands in vite-ssg](https://github.com/antfu/vite-ssg#state-serialization)
- [SSR-Best-Practices für Vue.js](https://vuejs.org/guide/best-practices/security.html#server-side-rendering-ssr)

## Manuelle SSR-Schlüssel %{#Manual-SSR-keys}%

VueFire leitet nach Möglichkeit automatisch einen SSR-Schlüssel aus dem Pfad des Dokuments oder der Collection ab. Es gibt daher einige Fälle, in denen **du manuell einen `ssrKey` angeben musst**:

- Wenn du Abfragen verwendest. Eine Firestore-Abfrage hat keinen Pfad, und eine Realtime-Database-Abfrage teilt ihren Pfad mit allen anderen Abfragen auf dieselben Daten.
- Wenn du dasselbe Dokument mehrmals bindest

Gib in diesen Fällen den `ssrKey` als zweites Argument an `useDocument()`, `useCollection()` usw. an:

<FirebaseExample>

```ts
useDatabaseList(queryRef, { ssrKey: 'my-quiz' })
```

```ts
useCollection(queryRef, { ssrKey: 'my-quiz' })
```

</FirebaseExample>

## Verwendung außerhalb von Komponenten %{#Usage-outside-of-components}%

Wenn du VueFire-Composables außerhalb von Komponenten verwendest, z. B. `useDocument()` in einem [Pinia](https://pinia.vuejs.org)-Store, musst du auf dem Server selbst darauf warten, dass die Daten geladen sind. VueFire kann `onServerPrefetch()` dann nicht für dich aufrufen, also musst du das manuell tun. VueFire stellt eine Funktion bereit, die alle ausstehenden Promises der verschiedenen Composables (`useDocument()`, `useDatabaseObject()` usw.) liefert. Du musst sie in **jeder Komponente verwenden, die die Daten nutzt**:

```vue
<script setup>
import { onServerPrefetch } from 'vue'
import { useQuizStore } from '~/stores/quiz'
import { usePendingPromises } from 'vuefire'

// dieser Store ruft beim Erstellen intern `useDocument()` auf
const quizStore = useQuizStore()

// `useDocument()` wurde in `useQuizStore()` aufgerufen, aber diese Komponente weiß nichts davon
onServerPrefetch(() => usePendingPromises())
</script>
```

Empfohlen ist zwar `onServerPrefetch()`, du kannst aber auch [`<Suspense>` verwenden](https://vuejs.org/guide/built-ins/suspense.html#suspense), um `await` in `setup()` nutzen zu können:

```vue
<script setup>
import { useQuizStore } from '~/stores/quiz'
import { usePendingPromises } from 'vuefire'

// dieser Store ruft beim Erstellen intern `useDocument()` auf
const quizStore = useQuizStore()

// da `useDocument()` aufgerufen wurde
await usePendingPromises()
</script>
```
