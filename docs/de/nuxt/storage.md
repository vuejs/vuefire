---
description: Konfiguriere den Firebase-Storage-Bucket für Nuxt, lade eine Datei aus dem Browser hoch und zeige Fortschritt und Download-URL an.
---

# Cloud Storage in Nuxt %{#Cloud-Storage-in-Nuxt}%

Kopiere den Bucket-Namen aus deiner Firebase-Web-App in `vuefire.config.storageBucket`. Verwende den Bucket-Namen ohne `gs://`. Das Modul importiert die [Storage-Composables](./configuration.md#Auto-imports) automatisch.

## Eine Datei anzeigen %{#Display-a-file}%

Lade ein Bild nach `images/banner.jpg` in den [Storage-Emulator](./emulators.md) oder einen Test-Bucket hoch. Erlaube dem vorgesehenen Benutzer, das Objekt zu lesen. Importiere `ref` von Firebase als `storageRef`, um es von `ref` aus Vue zu unterscheiden.

Die Datei kann zwischen dem serverseitigen Rendering und dem ersten Lesevorgang im Browser verschwinden. Rendere auf dem Server und während der Hydration dieselbe Lademeldung. Zeige das Bild nach dem Einhängen nur an, wenn der Lesevorgang im Browser erfolgreich ist. Schlägt er fehl, startet `refresh()` eine neue Anfrage.

```vue
<script setup>
import { ref as storageRef } from 'firebase/storage'

const banner = storageRef(useFirebaseStorage(), 'images/banner.jpg')
const { promise, refresh } = useStorageFileUrl(banner)
const loading = ref(true)
const bannerUrl = ref(null)

async function loadBanner(request) {
  loading.value = true
  bannerUrl.value = await request
  loading.value = false
}

onMounted(() => loadBanner(promise.value))
</script>

<template>
  <p v-if="loading">Loading banner…</p>
  <img v-else-if="bannerUrl" :src="bannerUrl" alt="Project banner" />
  <div v-else>
    <p role="alert">
      Could not load the banner. Check your connection, the file path and Storage read permissions.
    </p>
    <button type="button" @click="loadBanner(refresh())">Try again</button>
  </div>
</template>
```

## Das Bild ersetzen %{#Replace-the-image}%

Verwende dieses Beispiel anstelle der schreibgeschützten Komponente. Es schreibt jedes Mal in denselben Pfad. Wähle für persönliche Dateien einen Pfad, der auf den angemeldeten Benutzer beschränkt ist, und setze den Besitz in [Storage Security Rules](https://firebase.google.com/docs/storage/security) durch.

```vue
<script setup>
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

Die Dateiauswahl läuft im Browser. Wenn die anfängliche Datei privat ist und nur der Browser den aktuellen Benutzer kennt, platziere die Komponente innerhalb von [`<ClientOnly>`](./ssr.md#Browser-only-data). Metadaten und Dateiverwaltung behandelt der [Storage-Leitfaden](/de/guide/storage.md).
