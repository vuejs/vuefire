---
description: Configurez le bucket Firebase Storage pour Nuxt, téléversez un fichier depuis le navigateur et affichez sa progression et son URL de téléchargement.
---

# Cloud Storage dans Nuxt %{#Cloud-Storage-in-Nuxt}%

Copiez le nom du bucket de votre application web Firebase dans `vuefire.config.storageBucket`. Utilisez le nom du bucket sans `gs://`. Le module importe automatiquement les [composables Storage](./configuration.md#Auto-imports).

## Afficher un fichier %{#Display-a-file}%

Téléversez une image vers `images/banner.jpg` dans l’[émulateur Storage](./emulators.md) ou dans un bucket de test. Autorisez l’utilisateur concerné à lire l’objet. Importez le `ref` de Firebase sous le nom `storageRef` pour le distinguer du `ref` de Vue.

Le fichier peut disparaître entre le rendu côté serveur et la première lecture du navigateur. Affichez le même message de chargement sur le serveur et pendant l’hydratation. Après le montage, n’affichez l’image que si la lecture du navigateur réussit. En cas d’échec, `refresh()` lance une nouvelle requête.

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

## Remplacer l’image %{#Replace-the-image}%

Utilisez cet exemple à la place du composant en lecture seule. Il écrit à chaque fois au même chemin. Pour les fichiers personnels, choisissez un chemin propre à l’utilisateur connecté et faites respecter la propriété des fichiers avec les [Storage Security Rules](https://firebase.google.com/docs/storage/security).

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

Le sélecteur de fichiers s’exécute dans le navigateur. Si le fichier initial est privé et que seul le navigateur connaît l’utilisateur courant, placez le composant dans [`<ClientOnly>`](./ssr.md#Browser-only-data). Consultez le [guide Storage](/fr/guide/storage.md) pour les métadonnées et la gestion des fichiers.
