---
description: Greife mit VueFire-Composables auf Firebase-Dienste zu und initialisiere reine Browser-Dienste wie Analytics in Vue und Nuxt.
---

# Firebase-Dienste %{#Firebase-Services}%

Rufe ein Dienst-Composable im Setup der Komponente auf, um auf die Firebase-Instanz zuzugreifen, die das VueFire-Plugin konfiguriert hat. Für Auth [aktivierst du zuerst das Auth-Modul](./auth.md).

```vue
<script setup>
import {
  useFirebaseApp,
  useFirebaseAuth,
  useDatabase,
  useFirestore,
  useFirebaseStorage,
  // usw.
} from 'vuefire'

const firebaseApp = useFirebaseApp()
const auth = useFirebaseAuth()
const database = useDatabase()
const firestore = useFirestore()
const storage = useFirebaseStorage()
</script>
```

Rufe diese Composables im Setup auf. In Nuxt greifst du über die [Auto-Imports des Moduls](/de/nuxt/configuration.md#Auto-imports) auf die aktuelle App zu. Bei mehreren Firebase-Apps übergibst du die gewünschte Firebase-App an die passende SDK-Funktion, etwa `getFirestore(app)`.

## Andere Firebase-Dienste %{#Other-Firebase-Services}%

Für alle anderen Dienste, die VueFire nicht abdeckt, verwendest du das Firebase SDK direkt und übergibst die Firebase-App als ersten Parameter:

```vue
<script setup>
import { useFirebaseApp } from 'vuefire'
import { getMessaging } from 'firebase/messaging'

const firebaseApp = useFirebaseApp()
const messaging = getMessaging(firebaseApp)
</script>
```

Wenn du das sehr oft brauchst, kannst du dafür ein Composable erstellen:

::: code-group Dateien

```ts [composables/firebase-messaging.ts]
import { getMessaging } from 'firebase/messaging'
import { useFirebaseApp } from 'vuefire'

export function useFirebaseMessaging() {
  return getMessaging(useFirebaseApp())
}
```

```vue [MyComponent.vue]
<script setup>
import { useFirebaseMessaging } from '~/composables/firebase-messaging'

const messaging = useFirebaseMessaging()
</script>
```

:::

Verwende reine Browser-Dienste wie Messaging und Analytics nur in unterstützten Browserumgebungen. Initialisiere Analytics zum Beispiel in deinem Client-Einstiegspunkt, nachdem du die Browserunterstützung geprüft hast.

```ts
import { getAnalytics, isSupported } from 'firebase/analytics'
import { firebaseApp } from './firebase'

isSupported().then((supported) => {
  if (supported) getAnalytics(firebaseApp)
})
```

## Nuxt %{#Nuxt}%

Für reine Browser-Dienste wie Analytics verwendest du ein Client-Plugin, nachdem du [Nuxt VueFire konfiguriert](/de/nuxt/getting-started.md) hast. Lege diese Datei unter `app/plugins/analytics.client.ts` ab (`plugins/analytics.client.ts` in Nuxt 3). Das Suffix `.client` hält das Plugin aus dem serverseitigen Rendering heraus.

```ts
import { getAnalytics, isSupported } from 'firebase/analytics'

export default defineNuxtPlugin(async () => {
  const app = useFirebaseApp()
  const analytics = (await isSupported()) ? getAnalytics(app) : null
  return { provide: { analytics } }
})
```

Lies `useNuxtApp().$analytics` im Client-Code. Prüfe, ob es verfügbar ist, bevor du Events protokollierst. Zur Registrierung und Reihenfolge sieh dir [Nuxt-Plugins](https://nuxt.com/docs/4.x/guide/directory-structure/app/plugins) an.
