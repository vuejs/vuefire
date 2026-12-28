---
description: Lade aus Vue Dateien in Firebase Cloud Storage hoch, verfolge den Fortschritt und zeige Download-URLs und Dateimetadaten an.
---

# Firebase Storage %{#Firebase-Storage}%

Mit VueFire zeigst du Dateien an, überwachst Uploads und liest Metadaten. In Nuxt folgst du [Cloud Storage in Nuxt](/de/nuxt/storage.md).

## Installation %{#Installation}%

Kopiere beim [Initialisieren von Firebase](./getting-started.md#Setup) den Bucket-Namen aus deiner Firebase-Web-App in `storageBucket`. Übernimm den Namen unverändert, ohne Präfix `gs://`. Konfiguriere [Storage Security Rules](https://firebase.google.com/docs/storage/security) für die Benutzer und Pfade, die Zugriff brauchen.

## Dateien hochladen %{#Uploading-Files}%

Diese Komponente ersetzt `images/banner.jpg` in einem Test-Bucket. Für persönliche Dateien verwendest du einen Pfad pro Benutzer. Der Upload startet, sobald du im Browser ein JPEG auswählst.

```vue
<script setup>
import { ref } from 'vue'
import { useFirebaseStorage, useStorageFile } from 'vuefire'
import { ref as storageRef } from 'firebase/storage'

const banner = storageRef(useFirebaseStorage(), 'images/banner.jpg')
const { url, upload, uploadTask, uploadProgress, refresh } = useStorageFile(banner)
const uploaded = ref(false)
const uploadFailed = ref(false)
const refreshing = ref(false)
const lookupFailed = ref(false)
const showLink = ref(true)

async function replaceBanner(event) {
  const file = event.target.files?.[0]
  if (!file) return
  uploaded.value = uploadFailed.value = lookupFailed.value = false
  showLink.value = false
  try {
    await upload(file)
  } catch {
    uploadFailed.value = true
    showLink.value = !!url.value
    if (!showLink.value) await refreshBanner()
    return
  } finally {
    event.target.value = ''
  }
  await refreshBanner()
  uploaded.value = true
}

async function refreshBanner() {
  refreshing.value = true
  lookupFailed.value = false
  try {
    const [downloadUrl] = await refresh()
    if (downloadUrl) showLink.value = true
    else lookupFailed.value = true
  } catch {
    lookupFailed.value = true
  } finally {
    refreshing.value = false
  }
}
</script>

<template>
  <label>
    New banner
    <input type="file" accept="image/jpeg" :disabled="!!uploadTask || refreshing" @change="replaceBanner" />
  </label>
  <progress v-if="uploadTask" :value="uploadProgress ?? 0" max="1">Uploading</progress>
  <p v-if="uploadFailed" role="alert">Upload failed. Check the connection and write permissions, then retry.</p>
  <p v-if="uploaded">Upload complete.</p>
  <p v-if="refreshing">Checking download link…</p>
  <p v-else-if="lookupFailed" role="status">
    Could not check the download link. Refresh to try again.
  </p>
  <a v-if="showLink && url" :href="url">{{ lookupFailed ? 'Last known link' : 'Open banner' }}</a>
  <button type="button" :disabled="!!uploadTask || refreshing" @click="refreshBanner">
    Refresh banner
  </button>
</template>
```

`uploadProgress` liegt während einer Übertragung zwischen null und eins. `uploadTask` wird geleert, wenn die Übertragung abgeschlossen ist. Warte auf `url`, bevor du einen Download-Link anbietest. Ändert sich eine Datei ausserhalb der Komponente, rufst du `refresh()` auf, um ihre URL und Metadaten erneut anzufordern.

## Dateien herunterladen %{#Downloading-Files}%

`useStorageFileUrl()` liefert eine reaktive URL. Auch bei einem vorübergehenden Netzwerkfehler kann die Anfrage `null` ergeben. Zeige ein vorhandenes Bild beim erneuten Versuch weiter an.

```vue
<script setup>
import { onMounted, ref } from 'vue'
import { useFirebaseStorage, useStorageFileUrl } from 'vuefire'
import { ref as storageRef } from 'firebase/storage'

const banner = storageRef(useFirebaseStorage(), 'images/banner.jpg')
const { url, promise, refresh } = useStorageFileUrl(banner)
const lookupFailed = ref(false)

async function checkBanner(request) {
  const result = await request
  if (request === promise.value) lookupFailed.value = result === null
}

onMounted(() => checkBanner(promise.value))
</script>

<template>
  <p v-if="lookupFailed" role="alert">Could not load the URL. Refresh to try again.</p>
  <img v-if="url" :src="url" alt="Project banner" />
  <p v-else-if="!lookupFailed">Loading banner…</p>
  <button type="button" @click="checkBanner(refresh())">Refresh banner</button>
</template>
```

<!-- next -->

Auf `main` (noch nicht veröffentlicht, für VueFire 3.5 geplant) beschreiben `pending` und `error` die neueste Anfrage. Eine neue Anfrage löscht den vorherigen Fehler. Das Promise ergibt bei einem fehlgeschlagenen Lesezugriff weiterhin `null`.

```vue
<script setup>
import { onMounted, ref } from 'vue'
import { useFirebaseStorage, useStorageFileUrl } from 'vuefire'
import { ref as storageRef } from 'firebase/storage'

const banner = storageRef(useFirebaseStorage(), 'images/banner.jpg')
const { url, pending, error, refresh } = useStorageFileUrl(banner)
const mounted = ref(false)
onMounted(() => {
  mounted.value = true
})
</script>

<template>
  <img v-if="url" :src="url" alt="Project banner" />
  <p v-if="mounted && pending">Loading banner…</p>
  <p v-else-if="mounted && error" role="alert">
    {{ error.code === 'storage/object-not-found' ? 'No banner yet.' : 'Could not load the banner.' }}
  </p>
  <button type="button" :disabled="mounted && pending" @click="refresh()">Refresh banner</button>
</template>
```

`useStorageFileMetadata()` liefert dieselben Werte und berücksichtigt auch `update()`, dessen Promise fehlschlägt, wenn Firebase die Änderung ablehnt. Bei `useStorageFile()` verwendest du `urlPending`, `urlError`, `metadataPending` und `metadataError`. `uploadError` beschreibt weiterhin den Upload.

Bei SSR überträgt der Server `error` nicht an den Browser. Nach einem fehlgeschlagenen Lesezugriff kann `pending` im Browser anfangs `true` sein, oder es fehlen sowohl die URL als auch der Fehler. Zeige Lade- und Fehlermeldungen erst nach dem Mounten an, um Abweichungen bei der Hydration zu vermeiden.

<!-- end -->

<!-- next -->

## Dateien auflisten %{#Listing-files}%

Auf `main` (noch nicht veröffentlicht, für VueFire 3.5 geplant) listet `useStorageList()` die Dateien und Ordner auf, die direkt in einem Ordner liegen. `items` enthält die Dateien und `prefixes` die Ordner, beide als Storage-Referenzen. Die [Storage Security Rules](https://firebase.google.com/docs/storage/security) müssen `list` für den Ordner erlauben.

```vue
<script setup>
import { onMounted, ref } from 'vue'
import { ref as storageRef } from 'firebase/storage'
import { useFirebaseStorage, useStorageList } from 'vuefire'

const photos = storageRef(useFirebaseStorage(), 'photos')
const { items, prefixes, hasMore, pending, error, loadMore, refresh } = useStorageList(photos, {
  maxResults: 20,
})
const mounted = ref(false)
onMounted(() => {
  mounted.value = true
})
</script>

<template>
  <ul>
    <li v-for="folder in prefixes" :key="'folder:' + folder.fullPath">{{ folder.name }}/</li>
    <li v-for="file in items" :key="'file:' + file.fullPath">{{ file.name }}</li>
  </ul>
  <p v-if="mounted && error" role="alert">Die Liste konnte nicht geladen werden.</p>
  <button v-if="hasMore" type="button" :disabled="mounted && pending" @click="loadMore()">Mehr laden</button>
  <button type="button" :disabled="mounted && pending" @click="refresh()">Neu laden</button>
</template>
```

`maxResults` legt die Seitengrösse fest, von 1 bis 1000. Ohne diese Angabe hat eine Seite bis zu 1000 Einträge. `loadMore()` fügt die nächste Seite hinzu, und `hasMore` zeigt an, ob es eine gibt. Schlägt eine weitere Seite fehl, bleiben die geladenen Dateien sichtbar und `loadMore()` versucht es erneut. Schlägt die erste Seite fehl, rufe `refresh()` auf. Verweigert Firebase den Zugriff, wird die Liste geleert.

Die Liste aktualisiert sich nicht von selbst. Rufe `refresh()` auf, nachdem du eine Datei hochgeladen oder gelöscht hast. Die Liste beginnt dann wieder bei der ersten Seite. Um Bilder anzuzeigen, übergib jede Datei an eine Kindkomponente, die `useStorageFileUrl()` aufruft.

Bei SSR rendert der Server die erste Seite, und der Browser lädt sie während der Hydration erneut. Zeige Lade- und Fehlermeldungen wie bei einzelnen Dateien erst nach dem Mounten an.

<!-- end -->

## Eine Datei löschen %{#Deleting-a-file}%

**In VueFire 3.4** bietet die Bindung eine Löschfunktion. Rufe `deleteObject()` auf derselben Bindung auf, die du zum Hochladen und Anzeigen der Datei verwendest. Warte zuerst, bis ein laufender Upload abgeschlossen ist. Während des Löschens lehnt die Bindung weitere Uploads und Löschanfragen für dieselbe Datei ab. Warte auf `deleteObject()`, bevor du eine Ersatzdatei hochlädst.

```ts
import { useFirebaseStorage, useStorageFile } from 'vuefire'
import { ref as storageRef } from 'firebase/storage'

const banner = storageRef(useFirebaseStorage(), 'images/banner.jpg')
const { deleteObject, uploadTask } = useStorageFile(banner)

async function removeBanner() {
  if (uploadTask.value) return
  await deleteObject()
}
```

Sobald Firebase das Löschen bestätigt, setzt VueFire die URL, die Metadaten und den Upload-Status der Datei zurück. Schlägt das Löschen fehl, wird das Promise abgelehnt und die bisherigen Werte bleiben erhalten. Ist keine Datei ausgewählt, hat `deleteObject()` keine Wirkung.

**VueFire 3.3.0** stellt `deleteObject` nicht über die Bindung bereit. Importiere `deleteObject` aus `firebase/storage` und rufe `await deleteObject(banner)` mit der Storage-Referenz auf. Verhindere gleichzeitige Uploads und entferne die Datei nach erfolgreichem Löschen aus der Anzeige.

<!-- next -->

Auf `main` (noch nicht veröffentlicht) merkt sich `useStorageFile()` die aktuellen Pfade für URL und Metadaten. Wechseln beide zu einer anderen Datei und löschst du die vorherige Datei in einer anderen Vue-App, können deren URL und Metadaten im Hydrationscache der ersten App verbleiben. Wenn du die Datei erneut auswählst, werden URL und Metadaten automatisch neu geladen. Um den Cache der ersten App zu aktualisieren, wähle die Datei in einer Bindung aus, die im Kontext dieser App erstellt wurde. Ist die Datei dort schon ausgewählt, rufe `refresh()` auf.

Stimme Uploads zwischen den Clients ab. Warte, bis `deleteObject()` erfolgreich abgeschlossen ist, bevor du die Datei am selben Pfad ersetzt. Lädt ein anderer Client die neue Datei hoch, bevor Firebase die Löschung verarbeitet, kann Firebase auch die neue Datei löschen. Erfolgt der Upload nach der Löschung bei Firebase, aber noch vor Abschluss von `deleteObject()`, kann VueFire die URL und Metadaten der neuen Datei aus dem Cache entfernen. Das Leeren des Caches löscht die Datei selbst nicht. Wähle die neue Datei aus und rufe bei Bedarf `refresh()` auf.

<!-- end -->

## Dateimetadaten %{#File-metadata}%

Bei `useStorageFile()` solltest du auf `updateMetadata()` warten, bevor du die Datei wechselst oder löschst. Wenn ein neuer Vorgang das Update ablöst, kann das Promise `null` zurückgeben, obwohl Firebase die Änderung gespeichert hat. Wähle die betroffene Datei aus und prüfe ihre Metadaten mit `refresh()`.

Mit `useStorageFileMetadata()` liest du Grösse, Content-Type und weitere Metadaten. Für gezielte Änderungen stellt es `refresh()` und `update()` bereit. Das vollständige Composable `useStorageFile()` stellt ausserdem `metadata` bereit.

```vue
<script setup>
import { ref as storageRef } from 'firebase/storage'
import { useFirebaseStorage, useStorageFileMetadata } from 'vuefire'

const banner = storageRef(useFirebaseStorage(), 'images/banner.jpg')
const { metadata, refresh } = useStorageFileMetadata(banner)
</script>

<template>
  <p v-if="metadata">{{ metadata.contentType }} · {{ metadata.size }} bytes</p>
  <button @click="refresh()">Refresh metadata</button>
</template>
```
