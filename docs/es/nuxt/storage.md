---
description: Configura el bucket de Firebase Storage en Nuxt, sube un archivo desde el navegador y muestra su progreso y su URL de descarga.
---

# Cloud Storage en Nuxt %{#Cloud-Storage-in-Nuxt}%

Copia el nombre del bucket de tu app web de Firebase en `vuefire.config.storageBucket`. Usa el nombre del bucket sin `gs://`. El módulo importa automáticamente los [composables de Storage](./configuration.md#Auto-imports).

## Mostrar un archivo %{#Display-a-file}%

Sube una imagen a `images/banner.jpg` en el [emulador de Storage](./emulators.md) o en un bucket de prueba. Permite que el usuario previsto lea el objeto. Importa el `ref` de Firebase como `storageRef` para distinguirlo del `ref` de Vue.

El archivo puede desaparecer entre el renderizado en el servidor y la primera lectura del navegador. Renderiza el mismo mensaje de carga en el servidor y durante la hidratación. Después del montaje, muestra la imagen solo si la lectura del navegador tiene éxito. Si falla, `refresh()` inicia una nueva solicitud.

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

## Sustituir la imagen %{#Replace-the-image}%

Usa este ejemplo en lugar del componente de solo lectura. Escribe siempre en la misma ruta. Para archivos personales, elige una ruta limitada al usuario que ha iniciado sesión y aplica la propiedad de los archivos en las [Storage Security Rules](https://firebase.google.com/docs/storage/security).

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

El selector de archivos se ejecuta en el navegador. Si el archivo inicial es privado y solo el navegador conoce al usuario actual, coloca el componente dentro de [`<ClientOnly>`](./ssr.md#Browser-only-data). Consulta la [guía de Storage](/es/guide/storage.md) para los metadatos y la gestión de archivos.
