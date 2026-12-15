---
description: Configure the Firebase Storage bucket for Nuxt, upload a file from the browser and show its progress and download URL.
---

# Cloud Storage in Nuxt

Copy the bucket name from your Firebase web app into `vuefire.config.storageBucket`. Use the bucket name without `gs://`. The module auto-imports the [Storage composables](./configuration.md#Auto-imports).

## Display a file

Upload an image to `images/banner.jpg` in the [Storage emulator](./emulators.md) or a test bucket. Allow the intended user to read the object. Import Firebase's `ref` as `storageRef` to distinguish it from Vue's `ref`.

The file can disappear between server rendering and the browser's first read. Check the result of that read before displaying a URL restored from the server.

```vue
<script setup>
import { ref as storageRef } from 'firebase/storage'

const banner = storageRef(useFirebaseStorage(), 'images/banner.jpg')
const { url, promise } = useStorageFileUrl(banner)
const missing = ref(false)

onMounted(async () => {
  missing.value = (await promise.value) === null
})
</script>

<template>
  <p v-if="missing">Check the file path and Storage read permissions.</p>
  <img v-else-if="url" :src="url" alt="Project banner" />
  <p v-else>Loading banner…</p>
</template>
```

## Replace the image

Use this example in place of the read-only component. It writes to the same path each time. For personal files, choose a path scoped to the signed-in user and enforce ownership in [Storage Security Rules](https://firebase.google.com/docs/storage/security).

```vue
<script setup>
import { ref as storageRef } from 'firebase/storage'

const banner = storageRef(useFirebaseStorage(), 'images/banner.jpg')
const { url, upload, uploadTask, uploadProgress, uploadError } =
  useStorageFile(banner)

async function replaceBanner(event) {
  const file = event.target.files?.[0]
  if (!file) return
  try {
    await upload(file)
  } catch {
    // VueFire exposes the failure through uploadError.
  } finally {
    event.target.value = ''
  }
}
</script>

<template>
  <label>
    New banner
    <input type="file" accept="image/jpeg" :disabled="!!uploadTask" @change="replaceBanner" />
  </label>
  <progress v-if="uploadTask" :value="uploadProgress ?? 0" max="1">Uploading</progress>
  <p v-if="uploadError" role="alert">Upload failed. Check Storage write permissions.</p>
  <a v-else-if="url" :href="url">Open banner</a>
</template>
```

The file picker runs in the browser. If the initial file is private and only the browser knows the current user, place the component inside [`<ClientOnly>`](./ssr.md#Browser-only-data). See the [Storage guide](/guide/storage.md) for metadata and file management.
