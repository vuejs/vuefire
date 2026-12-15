---
description: Migriere Bindungen aus VueFire 2 auf VueFire 3 und passe bestehende Vue-Komponenten an das modulare Firebase SDK an.
---

# Upgrade auf VueFire v3 %{#Upgrading-to-VueFire-v3}%

VueFire v2 und VueFire v3 haben viel gemeinsam, doch zwischen ihnen hat sich im Vue.js-Ökosystem etwas Großes getan: die Composition API. Außerdem hat sich das Firebase SDK selbst stark weiterentwickelt. VueFire v3 baut auf der Composition API auf und bietet einen idiomatischen Weg, Firebase mit Vue.js zu verwenden, der mit **Vue 2 und Vue 3** funktioniert. Wenn du also noch Vue 2 nutzt, kannst du auf VueFire v3 aktualisieren und die Composition API oder die Options API verwenden, solange du **Vue 2.7 einsetzt**. VueFire v3 setzt außerdem auf das neue Firebase SDK v9, das eine modulare API bietet und die endgültige Größe deiner Anwendung deutlich verringert.

Für ein Upgrade auf VueFire v3 gelten daher diese Voraussetzungen:

- Vue 2.7 oder höher
- Firebase SDK v9 oder höher

## Allgemeine Empfehlungen %{#General-recommendations}%

VueFire 3 führt eine Composition API ein, die flexibler und leistungsfähiger ist als die Options API. Die bestehende Options API bleibt dabei so nah wie möglich an der Version aus v2. Intern ist sie als Wrapper um die Composition API umgesetzt.

Ersetze beim Umstieg auf VueFire 3 `$rtdbBind()` und `$rtdbUnbind()` durch `$databaseBind()` und `$databaseUnbind()`.

## Veraltete APIs %{#Deprecations}%

`firestorePlugin` und `rtdbPlugin` sind jetzt zugunsten von _Modulen_ veraltet. Sie sind noch verfügbar, werden aber in der nächsten Major-Version entfernt. Verwende stattdessen `VueFire`, `VueFireFirestoreOptionsAPI` und `VueFireDatabaseOptionsAPI`:

```ts
import { createApp } from 'vue'
import {
  VueFire,
  VueFireFirestoreOptionsAPI,
  VueFireDatabaseOptionsAPI,
} from 'vuefire'
import { firebaseApp } from './firebase'

const app = createApp({})
app.use(VueFire, {
  firebaseApp,
  modules: [
    VueFireFirestoreOptionsAPI(),
    VueFireDatabaseOptionsAPI(),
  ],
})
```

## Breaking Changes %{#Breaking-changes}%

### Entfernung der Option `serialize` für Firestore %{#Removal-of-serialize-option-for-Firestore}%

Firestore unterstützt ein natives Gegenstück zur Option `serialize`: den [Firestore Data Converter](https://firebase.google.com/docs/firestore/query-data/get-data#custom_objects). Damit kannst du deine Daten in eine Klasseninstanz umwandeln. Das ist der empfohlene Weg, Firestore mit VueFire zu verwenden **und typsicher zu machen**.

Ersetze bei Bindungen mit der **Options API** die Option `serialize` durch `converter` in `VueFireFirestoreOptionsAPI()`. Einen gemeinsamen Standardwert für Composition API und Options API legst du mit [`globalFirestoreOptions.converter`](../guide/global-options.md) fest.

```ts
import { createApp } from 'vue'
import {
  VueFire,
  VueFireFirestoreOptionsAPI,
  firestoreDefaultConverter,
} from 'vuefire'
import { firebaseApp } from './firebase'

const app = createApp({})
app.use(VueFire, {
  firebaseApp,
  modules: [
    VueFireFirestoreOptionsAPI({
      converter: {
        toFirestore: firestoreDefaultConverter.toFirestore,
        fromFirestore(snapshot, options) {
          const data = firestoreDefaultConverter.fromFirestore(snapshot, options)
          if (data) data.label = data.text ?? snapshot.id
          return data
        },
      },
    }),
  ],
})
```

Wie beim Vorgänger `serialize` fügt der Standard-Converter deinen Daten die Eigenschaft `id` hinzu. Ein eigener Converter ersetzt ihn. Importiere also `firestoreDefaultConverter` und verwende ihn wieder, um die `id` zu behalten.

Wenn du sie lokal beim Aufruf von `$bind()` verwendet hast, nutzt du jetzt die Methode `.withConverter()` an deiner Datenquelle. Du kannst den Standard-Converter wiederverwenden und erweitern:

```ts
import { firestoreDefaultConverter } from 'vuefire'

const usersRef = collection(db, 'users').withConverter({
  // du kannst den Standard-Converter direkt verwenden
  toFirestore: firestoreDefaultConverter.toFirestore,
  fromFirestore: (snapshot, options) => {
    // oder ihn wiederverwenden und erweitern
    const data = firestoreDefaultConverter.fromFirestore(snapshot, options)
    return new User(data)
  }
})
```

### `$bind` heißt jetzt `$firestoreBind` %{#Rename-bind-to-firestoreBind}%

Die Methode `$bind` heißt jetzt `$firestoreBind`, um Konflikte mit anderen Bibliotheken zu vermeiden. Ebenso heißt `$unbind` jetzt `$firestoreUnbind`.

### `$rtdbBind` heißt jetzt `$databaseBind` %{#Rename-rtdbBind-to-databaseBind}%

Die Methode `$rtdbBind` heißt jetzt `$databaseBind`, damit die Benennung einheitlich ist und zum Firebase SDK passt. Ebenso heißt `$rtdbUnbind` jetzt `$databaseUnbind`.

### Geänderte Standardwerte für `reset` und `wait` %{#Default-changes-to-reset-and-wait}%

Der Standardwert von `reset` ist jetzt `false` und der von `wait` jetzt `true`. Das ist als Verbesserung gedacht: So lassen sich neue _Dokumente_ oder _Collections_ leichter laden, ohne die Ansicht zu beeinflussen, während die Daten zum ersten Mal aus Firebase abgerufen werden. Wenn du das alte Verhalten möchtest, kannst du diese Einstellungen global erzwingen:

```ts
app.use(VueFire, {
  firebaseApp,
  modules: [
    VueFireFirestoreOptionsAPI({
      // gleiches Verhalten wie in vuefire v2
      reset: true,
      wait: false,
    }),
    VueFireDatabaseOptionsAPI({
      // gleiches Verhalten wie in vuefire v2
      reset: true,
      wait: false,
    }),
  ]
})
```

## Vuexfire %{#Vuexfire}%

::: tip Tipp
Wenn du [Pinia](https://pinia.vuejs.org/) verwendest, sieh dir stattdessen den [Pinia-Leitfaden](./subscriptions-external.md#Pinia) an.
:::

Für Vuexfire gibt es ab VueFire 3 keinen exakten Ersatz. Der Grund ist, dass Pinia zur neuen De-facto-Lösung für Stores in Vue geworden ist.

Eine Anleitung zur Verwendung von VueFire mit Vuex findest du [hier](./vuex.md).
