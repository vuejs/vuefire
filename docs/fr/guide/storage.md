---
description: Téléversez des fichiers vers Firebase Cloud Storage depuis Vue, suivez la progression et affichez les URL de téléchargement et les métadonnées des fichiers.
---

# Firebase Storage %{#Firebase-Storage}%

Utilisez VueFire pour afficher des fichiers, suivre les téléversements et lire les métadonnées. Avec Nuxt, suivez [Cloud Storage dans Nuxt](/fr/nuxt/storage.md).

## Installation %{#Installation}%

Copiez le nom du bucket de votre application web Firebase dans `storageBucket` lors de l’[initialisation de Firebase](./getting-started.md#Setup). Gardez le nom tel qu’il est fourni, sans préfixe `gs://`. Configurez les [Storage Security Rules](https://firebase.google.com/docs/storage/security) pour les utilisateurs et les chemins qui ont besoin d’y accéder.

## Téléverser des fichiers %{#Uploading-Files}%

Ce composant remplace `images/banner.jpg` dans un bucket de test. Utilisez un chemin propre à chaque utilisateur pour les fichiers personnels. Le téléversement démarre lorsque vous sélectionnez un JPEG dans le navigateur.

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

`uploadProgress` va de zéro à un pendant un transfert. `uploadTask` est remis à zéro à la fin du transfert. Attendez `url` avant de proposer un lien de téléchargement. Si un fichier change en dehors du composant, appelez `refresh()` pour redemander son URL et ses métadonnées.

## Télécharger des fichiers %{#Downloading-Files}%

`useStorageFileUrl()` fournit une URL réactive. Une panne réseau temporaire peut donner un résultat `null`. Gardez l’image disponible à l’écran pendant la nouvelle tentative.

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

Sur `main` (fonctionnalité prévue pour VueFire 3.5, pas encore publiée), `pending` et `error` décrivent la requête la plus récente. Une nouvelle requête efface l’erreur précédente. La promesse donne toujours `null` lorsqu’une lecture échoue.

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

`useStorageFileMetadata()` renvoie les mêmes valeurs et couvre aussi `update()`, dont la promesse est rejetée si Firebase refuse la modification. Avec `useStorageFile()`, utilisez `urlPending`, `urlError`, `metadataPending` et `metadataError`. `uploadError` décrit toujours l’envoi.

Avec le SSR, le serveur ne transmet pas `error` au navigateur. Après l’échec d’une lecture, `pending` peut valoir `true` au départ dans le navigateur, ou l’URL et l’erreur peuvent toutes deux être absentes. Affichez les messages de chargement et d’erreur après le montage pour éviter un écart d’hydratation.

<!-- end -->

<!-- next -->

## Lister les fichiers %{#Listing-files}%

Sur `main` (fonctionnalité prévue pour VueFire 3.5, pas encore publiée), `useStorageList()` liste les fichiers et les dossiers situés directement dans un dossier. `items` contient les fichiers et `prefixes` les dossiers, sous forme de références Storage. Les [règles de sécurité Storage](https://firebase.google.com/docs/storage/security) doivent autoriser `list` pour ce dossier.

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
  <p v-if="mounted && error" role="alert">Impossible de charger la liste.</p>
  <button v-if="hasMore" type="button" :disabled="mounted && pending" @click="loadMore()">Afficher plus</button>
  <button type="button" :disabled="mounted && pending" @click="refresh()">Recharger</button>
</template>
```

`maxResults` définit la taille d’une page, de 1 à 1000. Sans cette option, une page contient jusqu’à 1000 entrées. `loadMore()` ajoute la page suivante et `hasMore` indique s’il y en a une. Si une page suivante échoue, les fichiers déjà chargés restent visibles et `loadMore()` réessaie. Si la première page échoue, appelez `refresh()`. Si Firebase refuse l’accès, la liste est vidée.

La liste ne se met pas à jour toute seule. Appelez `refresh()` après avoir téléversé ou supprimé un fichier. La liste recommence alors à la première page. Pour afficher des images, passez chaque fichier à un composant enfant qui appelle `useStorageFileUrl()`.

Avec le SSR, le serveur effectue le rendu de la première page et le navigateur la recharge pendant l’hydratation. Comme pour les fichiers individuels, affichez les messages de chargement et d’erreur après le montage.

<!-- end -->

## Supprimer un fichier %{#Deleting-a-file}%

**Avec VueFire 3.4**, la liaison fournit une méthode de suppression. Appelez `deleteObject()` sur la liaison utilisée pour importer et afficher le fichier. Attendez la fin de tout envoi en cours. Pendant la suppression, la liaison refuse tout nouvel envoi ou toute autre demande de suppression pour ce fichier. Attendez que `deleteObject()` se termine avant d’envoyer un fichier de remplacement.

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

Dès que Firebase confirme la suppression, VueFire réinitialise l’URL, les métadonnées et l’état de l’envoi du fichier. Si la suppression échoue, la promesse est rejetée et les valeurs actuelles restent disponibles. Si aucun fichier n’est sélectionné, `deleteObject()` n’a aucun effet.

**VueFire 3.3.0** n’expose pas `deleteObject` sur la liaison. Importez `deleteObject` depuis `firebase/storage` et appelez `await deleteObject(banner)` avec la référence Storage. Bloquez les envois simultanés et retirez le fichier de l’interface une fois la suppression confirmée.

<!-- next -->

Sur `main` (version non publiée), `useStorageFile()` suit les chemins actuels de l’URL et des métadonnées. Si les deux passent à un autre fichier et que vous supprimez le fichier précédent depuis une autre application Vue, son URL et ses métadonnées peuvent rester dans le cache d’hydratation de la première application. Lorsque vous sélectionnez à nouveau le fichier, son URL et ses métadonnées se rechargent automatiquement. Pour mettre à jour le cache de la première application, sélectionnez le fichier dans une liaison créée dans le contexte de cette application. Si le fichier y est déjà sélectionné, appelez `refresh()`.

Coordonnez les envois entre les clients. Attendez que `deleteObject()` réussisse avant de remplacer un fichier au même chemin. Si un autre client envoie le nouveau fichier avant que Firebase traite la suppression, Firebase risque de le supprimer. Si cet envoi a lieu après la suppression du fichier initial par Firebase, mais avant la fin de `deleteObject()`, VueFire peut retirer du cache l’URL et les métadonnées du nouveau fichier. Vider le cache ne supprime pas le fichier. Pour le recharger, appelez `refresh()` lorsque ce fichier est sélectionné.

<!-- end -->

## Métadonnées des fichiers %{#File-metadata}%

Avec `useStorageFile()`, attendez la fin de `updateMetadata()` avant de changer de fichier ou de le supprimer. Si une autre opération remplace la mise à jour, la promesse peut renvoyer `null` même si Firebase a enregistré la modification. Sélectionnez le fichier concerné et utilisez `refresh()` pour vérifier ses métadonnées.

Utilisez `useStorageFileMetadata()` pour lire la taille, le type de contenu et les autres métadonnées. Il expose `refresh()` et `update()` pour les modifications explicites. Le composable complet `useStorageFile()` expose aussi `metadata`.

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
