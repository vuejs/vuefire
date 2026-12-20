---
description: Lade Firebase-Daten beim serverseitigen Rendering in Nuxt, vergib Schlüssel für Abfragen und hydriere Bindungen für angemeldete Benutzer.
---

# Serverseitiges Rendering in Nuxt %{#Server-side-rendering-in-Nuxt}%

Verwende serverseitiges Rendering (SSR), wenn die erste HTML-Antwort bereits Firebase-Daten enthalten soll. Nuxt VueFire registriert das VueFire-Plugin für jede Vue-App und überträgt die Anfangsdaten an den Browser. Du kannst dieselbe Komponente für das serverseitige Rendering und für Live-Updates verwenden.

## Was wo läuft %{#What-runs-where}%

1. Während des Setups registriert `useDocument()` oder `useCollection()` einen ersten Lesevorgang. Vue wartet vor dem Rendern auf die Prefetch-Hooks der Komponenten.
2. Nuxt VueFire speichert den Anfangszustand im Payload des aktuellen Requests. Zustand und ausstehende Lesevorgänge gehören zu dieser Vue-App, auch wenn sich Requests eine Firebase-App teilen.
3. Der Browser hydriert die Komponente aus dem Payload und hört auf Updates. Wenn du die Seite verlässt, beendet VueFire die Listener der Komponente.

Mit Nuxt VueFire 1.3 und VueFire 3.4 verwendet `useFirestore()` auf Servern mit nativem `AsyncLocalStorage` in Nuxt-Middleware und Plugins auch nach `await` die Firebase-App der aktuellen Anfrage. Das automatisch importierte `useFirebaseApp()` braucht den Nuxt-Kontext, der nach `await` verloren gehen kann. Für direkte Aufrufe des Firebase SDK speichere vor dem ersten `await` die App mit `const app = useFirebaseApp()` und übergib sie explizit an `getFirestore(app)`. Die Standard-App kann zu einer Gastsitzung gehören.

Lass die Rich-JSON-Payloads von Nuxt aktiviert. VueFire nutzt sie, um Firestore-Typen im Browser wiederherzustellen. Wenn ein `Timestamp` nach dem Neuladen der Seite seine Methode `toDate()` oder `toMillis()` verliert, prüfe deine [Nuxt-Version](./getting-started.md#Installation) und entferne eine eventuelle Einstellung `experimental.renderJsonPayloads: false`.

Für diese Bindungen in Komponenten musst du weder `useSSRInitialState()` noch `usePendingPromises()` aufrufen. Halte benutzerspezifische Refs im Setup oder in einem Composable, das aus dem Setup aufgerufen wird. Ein Ref auf Modulebene kann den Request überdauern.

## Einen SSR-Schlüssel wählen %{#Choose-an-SSR-key}%

VueFire kann einen Schlüssel aus dem Pfad eines Dokuments ableiten. Abfragen mit unterschiedlichen Filtern können sich diesen Pfad aber teilen. Gib jeder Bindung einen stabilen, eindeutigen `ssrKey`, wenn du Abfragen verwendest oder dieselbe Quelle zweimal bindest. Verwende auf dem Server und im Browser dieselben Schlüssel.

```vue
<script setup>
import { collection, query, where } from 'firebase/firestore'

const todos = collection(useFirestore(), 'todos')
const open = useCollection(query(todos, where('done', '==', false)), {
  ssrKey: 'todos-open',
})
const completed = useCollection(query(todos, where('done', '==', true)), {
  ssrKey: 'todos-completed',
})
</script>

<template>
  <p>{{ open.length }} open, {{ completed.length }} completed</p>
</template>
```

Probier das mit den [Todo-Daten](./realtime-data.md#Filter-a-Firestore-collection) aus. Sieh dir den Seitenquelltext an, um die anfänglichen Zahlen zu prüfen. Ändere dann das Feld `done` eines Dokuments und beobachte, wie sich die Zahlen im Browser aktualisieren.

## Daten nur im Browser %{#Browser-only-data}%

Wenn der Server die Daten eines Benutzers nicht lesen kann, verschiebe die Bindung in eine Kindkomponente und rendere diese innerhalb von [`<ClientOnly>`](https://nuxt.com/docs/4.x/api/components/client-only). Steckst du nur das Template in `<ClientOnly>`, läuft das Setup der Elternkomponente trotzdem auf dem Server.

```vue
<template>
  <ClientOnly>
    <PrivateTodos />
    <template #fallback>Loading your todos…</template>
  </ClientOnly>
</template>
```

Für eine reine Client-App setzt du `ssr: false` auf oberster Ebene von `nuxt.config.ts`. Statische und hybride Routen behandeln die [Deployment-Optionen](./deployment.md).

## Seiten für angemeldete Benutzer %{#Signed-in-pages}%

Die Persistenz im Browser allein kann den Besucher beim ersten HTTP-Request nicht identifizieren. Um eine private Seite auf dem Server zu rendern, konfigurierst du [Session-Cookies](./auth.md#Session-Cookie) und das Admin SDK. Mit einer verifizierten Sitzung kann sich der Server als der Benutzer anmelden. Die Firebase Security Rules des Benutzers gelten für das Web-SDK weiterhin.

Nuxt VueFire sendet bei Seiten, die für einen angemeldeten Benutzer gerendert werden, `Cache-Control: private, no-store`. Vermeide Prerendering und das Teilen gecachter Antworten für personalisierte Routen. Alles, was du renderst oder in den Payload serialisierst, ist im Browser verfügbar.

Wenn nach einem Neuladen Daten fehlen, vergleiche die [Antwort des Session-Endpunkts](./auth.md#Check-the-session-endpoint), die Leseberechtigungen und die SSR-Schlüssel. Bindungen ausserhalb des Komponenten-Setups behandelt der [allgemeine SSR-Leitfaden](/de/guide/ssr.md).
