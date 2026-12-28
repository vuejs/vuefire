---
description: Upload files to Firebase Cloud Storage from Vue, track progress and display download URLs and file metadata.
---

# Firebase Storage

Use VueFire to display files, monitor uploads and read metadata. In Nuxt, follow [Cloud Storage in Nuxt](/nuxt/storage.md).

## Installation

Copy the bucket name from your Firebase web app into `storageBucket` when [initializing Firebase](./getting-started.md#Setup). Keep the name as provided, without a `gs://` prefix. Configure [Storage Security Rules](https://firebase.google.com/docs/storage/security) for the users and paths that need access.

## Uploading Files

This component replaces `images/banner.jpg` in a test bucket. Use a per-user path for personal files. The upload starts when you select a JPEG in the browser.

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

`uploadProgress` ranges from zero to one during a transfer. `uploadTask` is cleared when the transfer finishes. Wait for `url` before offering a download link. If a file changes outside the component, call `refresh()` to request its URL and metadata again.

## Downloading Files

`useStorageFileUrl()` returns a reactive URL. A request that resolves to `null` can indicate a temporary network failure. Keep any available image visible while retrying.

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

On `main` (unreleased, planned for VueFire 3.5), `pending` and `error` describe the latest request. A new request clears the previous error. The promise still resolves to `null` when a read fails.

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

`useStorageFileMetadata()` returns the same values and also covers `update()`, which rejects when Firebase refuses the change. With `useStorageFile()`, use `urlPending`, `urlError`, `metadataPending` and `metadataError`. `uploadError` still describes the upload.

With SSR, the server does not send `error` to the browser. After a failed read the browser can start with `pending` set to `true`, or without a URL or an error. Show loading and error messages after mounting to avoid a hydration mismatch.

<!-- end -->

<!-- next -->

## Listing files

On `main` (unreleased, planned for VueFire 3.5), `useStorageList()` lists the files and folders directly inside a folder. `items` contains the files and `prefixes` the folders, both as Storage references. The [Storage Security Rules](https://firebase.google.com/docs/storage/security) must allow `list` for the folder.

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
  <p v-if="mounted && error" role="alert">Could not load the list.</p>
  <button v-if="hasMore" type="button" :disabled="mounted && pending" @click="loadMore()">Load more</button>
  <button type="button" :disabled="mounted && pending" @click="refresh()">Reload</button>
</template>
```

`maxResults` sets the page size, from 1 to 1000. Without it, a page has up to 1000 entries. `loadMore()` adds the next page and `hasMore` tells you whether there is one. If a later page fails, the loaded files stay visible and `loadMore()` tries again. If the first page fails, call `refresh()`. If Firebase denies access, the list is cleared.

The list does not update by itself. Call `refresh()` after uploading or deleting a file. It starts again at the first page. To show images, pass each file to a child component that calls `useStorageFileUrl()`.

With SSR, the server renders the first page and the browser loads it again during hydration. As with single files, show loading and error messages after mounting.

<!-- end -->

## Deleting a file

**In VueFire 3.4**, the binding includes a deletion helper. Call `deleteObject()` on the same binding you use to upload and display the file. Wait for any active upload to finish first. While deletion is pending, the binding rejects uploads and additional deletes for the same file. Await `deleteObject()` before uploading a replacement.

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

After Firebase confirms deletion, VueFire clears the URL, metadata and upload state for that file. If deletion fails, the promise rejects and the current values stay available. Calling `deleteObject()` without a selected file does nothing.

**VueFire 3.3.0** does not expose `deleteObject` on the binding. Import `deleteObject` from `firebase/storage` and call `await deleteObject(banner)` with the Storage reference. Prevent concurrent uploads and remove the file from the UI after deletion succeeds.

<!-- next -->

On `main` (unreleased), `useStorageFile()` tracks the paths currently used for the URL and metadata. If both move to another file, deleting the previous file from a different Vue app can leave its old URL and metadata in the first app’s hydration cache. Reselecting the file automatically reloads its URL and metadata. To update the first app’s cache, select the file in a binding created in that app’s context. If the file is already selected there, call `refresh()`.

Coordinate uploads across clients. Wait for `deleteObject()` to succeed before replacing a file at the same path. If another client uploads the replacement before Firebase processes the deletion, Firebase can delete the new file. If the upload happens after Firebase deletes the original but before `deleteObject()` resolves, VueFire can clear the replacement’s cached URL and metadata. Clearing the cache does not delete the file. Call `refresh()` with that file selected to reload it.

<!-- end -->

## File metadata

With `useStorageFile()`, await `updateMetadata()` before switching files or deleting. If another operation supersedes the update, the promise can resolve to `null` even when Firebase saved the change. Select the affected file and call `refresh()` to check its metadata.

Use `useStorageFileMetadata()` to read the size, content type and other metadata. It exposes `refresh()` and `update()` for explicit changes. The full `useStorageFile()` composable also exposes `metadata`.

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
