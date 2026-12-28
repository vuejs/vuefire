---
description: Sube archivos a Firebase Cloud Storage desde Vue, sigue el progreso y muestra las URL de descarga y los metadatos de los archivos.
---

# Firebase Storage %{#Firebase-Storage}%

Usa VueFire para mostrar archivos, supervisar las subidas y leer metadatos. En Nuxt, sigue [Cloud Storage en Nuxt](/es/nuxt/storage.md).

## Instalación %{#Installation}%

Copia el nombre del bucket de tu app web de Firebase en `storageBucket` al [inicializar Firebase](./getting-started.md#Setup). Mantén el nombre tal como se proporciona, sin el prefijo `gs://`. Configura las [Storage Security Rules](https://firebase.google.com/docs/storage/security) para los usuarios y las rutas que necesiten acceso.

## Subir archivos %{#Uploading-Files}%

Este componente sustituye `images/banner.jpg` en un bucket de prueba. Usa una ruta por usuario para los archivos personales. La subida empieza cuando seleccionas un JPEG en el navegador.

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

`uploadProgress` va de cero a uno durante una transferencia. `uploadTask` se vacía cuando termina la transferencia. Espera a tener `url` antes de ofrecer un enlace de descarga. Si un archivo cambia fuera del componente, llama a `refresh()` para volver a solicitar su URL y sus metadatos.

## Descargar archivos %{#Downloading-Files}%

`useStorageFileUrl()` proporciona una URL reactiva. Un fallo temporal de red puede dar como resultado `null`. Mantén visible la imagen disponible al reintentar.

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

En `main` (aún sin publicar, previsto para VueFire 3.5), `pending` y `error` describen la solicitud más reciente. Una solicitud nueva borra el error anterior. La promesa sigue resolviéndose con `null` cuando falla una lectura.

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

`useStorageFileMetadata()` devuelve los mismos valores y también abarca `update()`, cuya promesa se rechaza si Firebase no acepta el cambio. Con `useStorageFile()`, usa `urlPending`, `urlError`, `metadataPending` y `metadataError`. `uploadError` sigue describiendo la subida.

Con SSR, el servidor no envía `error` al navegador. Tras una lectura fallida, `pending` puede empezar en `true` en el navegador, o pueden faltar tanto la URL como el error. Muestra los mensajes de carga y de error después del montaje para evitar diferencias en la hidratación.

<!-- end -->

<!-- next -->

## Listar archivos %{#Listing-files}%

En `main` (aún sin publicar, previsto para VueFire 3.5), `useStorageList()` muestra los archivos y las carpetas que están directamente dentro de una carpeta. `items` contiene los archivos y `prefixes` las carpetas, ambos como referencias de Storage. Las [reglas de seguridad de Storage](https://firebase.google.com/docs/storage/security) deben permitir `list` en la carpeta.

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
  <p v-if="mounted && error" role="alert">No se pudo cargar la lista.</p>
  <button v-if="hasMore" type="button" :disabled="mounted && pending" @click="loadMore()">Cargar más</button>
  <button type="button" :disabled="mounted && pending" @click="refresh()">Recargar</button>
</template>
```

`maxResults` define el tamaño de la página, de 1 a 1000. Si no lo indicas, una página tiene hasta 1000 entradas. `loadMore()` añade la página siguiente y `hasMore` indica si existe. Si falla una página posterior, los archivos cargados siguen visibles y `loadMore()` lo intenta de nuevo. Si falla la primera página, llama a `refresh()`. Si Firebase deniega el acceso, la lista se vacía.

La lista no se actualiza sola. Llama a `refresh()` después de subir o eliminar un archivo. La lista vuelve a empezar por la primera página. Para mostrar imágenes, pasa cada archivo a un componente hijo que llame a `useStorageFileUrl()`.

Con SSR, el servidor renderiza la primera página y el navegador la vuelve a cargar después de la hidratación. Igual que con los archivos individuales, muestra los mensajes de carga y de error después del montaje.

<!-- end -->

## Eliminar un archivo %{#Deleting-a-file}%

**En VueFire 3.4**, la vinculación incluye un método de eliminación. Llama a `deleteObject()` en la misma vinculación que usas para subir y mostrar el archivo. Espera a que termine cualquier subida en curso. Durante la eliminación, la vinculación rechaza nuevas subidas y solicitudes de eliminación del mismo archivo. Espera a que termine `deleteObject()` antes de subir un archivo de reemplazo.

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

Cuando Firebase confirma la eliminación, VueFire restablece la URL, los metadatos y el estado de la subida del archivo. Si la eliminación falla, la promesa se rechaza y se conservan los valores actuales. Si no hay ningún archivo seleccionado, `deleteObject()` no hace nada.

**VueFire 3.3.0** no expone `deleteObject` en la vinculación. Importa `deleteObject` de `firebase/storage` y llama a `await deleteObject(banner)` con la referencia de Storage. Evita las subidas simultáneas y retira el archivo de la interfaz cuando se confirme la eliminación.

<!-- next -->

En `main` (aún sin publicar), `useStorageFile()` registra las rutas actuales de la URL y los metadatos. Si ambas pasan a otro archivo y eliminas el anterior desde otra aplicación Vue, su URL y sus metadatos pueden quedar en la caché de hidratación de la primera aplicación. Al volver a seleccionar el archivo, se recargan automáticamente la URL y los metadatos. Para actualizar la caché de la primera aplicación, selecciona el archivo en una vinculación creada en su contexto. Si ya está seleccionado allí, llama a `refresh()`.

Coordina las subidas entre clientes. Espera a que `deleteObject()` termine correctamente antes de reemplazar un archivo en la misma ruta. Si otro cliente sube el archivo nuevo antes de que Firebase procese la eliminación, Firebase puede eliminarlo. Si lo sube después de que Firebase elimine el original, pero antes de que termine `deleteObject()`, VueFire puede borrar de la caché la URL y los metadatos del archivo nuevo. Vaciar la caché no elimina el archivo. Con ese archivo seleccionado, llama a `refresh()` para volver a cargarlo.

<!-- end -->

## Metadatos de archivos %{#File-metadata}%

Con `useStorageFile()`, espera a que termine `updateMetadata()` antes de cambiar de archivo o eliminarlo. Si otra operación sustituye a la actualización, la promesa puede resolverse con `null` aunque Firebase haya guardado el cambio. Selecciona el archivo afectado y usa `refresh()` para comprobar sus metadatos.

Usa `useStorageFileMetadata()` para leer el tamaño, el tipo de contenido y otros metadatos. Expone `refresh()` y `update()` para hacer cambios explícitos. El composable completo `useStorageFile()` también expone `metadata`.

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
