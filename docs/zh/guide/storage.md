---
description: 在 Vue 中将文件上传到 Firebase Cloud Storage，跟踪上传进度，并显示下载 URL 和文件元数据。
---

# Firebase 存储 %{#Firebase-Storage}%

使用 VueFire 显示文件、监控上传并读取元数据。在 Nuxt 中，请参阅 [Nuxt 中的 Cloud Storage](/zh/nuxt/storage.md)。

## 安装 %{#Installation}%

在[初始化 Firebase](./getting-started.md#Setup) 时，从你的 Firebase Web 应用中复制存储桶名称，填入 `storageBucket`。请保持名称原样，不要添加 `gs://` 前缀。为需要访问的用户和路径配置 [Storage 安全规则](https://firebase.google.com/docs/storage/security)。

## 上传文件 %{#Uploading-Files}%

这个组件会替换测试存储桶中的 `images/banner.jpg`。对于个人文件，请使用按用户区分的路径。在浏览器中选择一个 JPEG 文件后，上传就会开始。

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

传输过程中，`uploadProgress` 的取值范围是 0 到 1。传输完成后，`uploadTask` 会被清空。请等到 `url` 可用后再提供下载链接。如果文件在组件之外发生了变化，请调用 `refresh()` 重新请求它的 URL 和元数据。

## 下载文件 %{#Downloading-Files}%

`useStorageFileUrl()` 提供响应式 URL。临时网络故障也可能导致请求返回 `null`。重试时保留已加载的图片。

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

在 `main` 分支上（尚未发布，计划在 VueFire 3.5 中提供），`pending` 和 `error` 反映最近一次请求的状态。发起新请求时会清除之前的错误。读取失败时，Promise 仍会以 `null` 兑现。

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

`useStorageFileMetadata()` 返回相同的值，也会反映 `update()` 的状态。如果 Firebase 拒绝更改，`update()` 的 Promise 会被拒绝。使用 `useStorageFile()` 时，请使用 `urlPending`、`urlError`、`metadataPending` 和 `metadataError`。`uploadError` 仍表示上传错误。

使用 SSR 时，服务器不会将 `error` 发送给浏览器。读取失败后，浏览器中的 `pending` 初始值可能为 `true`，也可能既没有 URL 也没有错误。请在挂载后再显示加载和错误信息，以免水合不匹配。

<!-- end -->

<!-- next -->

## 列出文件 %{#Listing-files}%

在 `main` 分支上（尚未发布，计划在 VueFire 3.5 中提供），`useStorageList()` 会列出某个文件夹下的直属文件和子文件夹。`items` 包含文件，`prefixes` 包含文件夹，两者都是 Storage 引用。[Storage 安全规则](https://firebase.google.com/docs/storage/security)必须允许对该文件夹执行 `list`。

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
  <p v-if="mounted && error" role="alert">无法加载列表。</p>
  <button v-if="hasMore" type="button" :disabled="mounted && pending" @click="loadMore()">加载更多</button>
  <button type="button" :disabled="mounted && pending" @click="refresh()">重新加载</button>
</template>
```

`maxResults` 设置每页的条目数，范围为 1 到 1000。未设置时，每页最多 1000 条。`loadMore()` 会追加下一页，`hasMore` 表示是否还有下一页。如果后续某一页加载失败，已加载的文件仍会显示，再次调用 `loadMore()` 即可重试。如果第一页加载失败，请调用 `refresh()`。如果 Firebase 拒绝访问，列表会被清空。

列表不会自动更新。上传或删除文件后，请调用 `refresh()`，列表会从第一页重新开始。要显示图片，请将每个文件传给一个调用 `useStorageFileUrl()` 的子组件。

使用 SSR 时，服务器会渲染第一页，浏览器在水合期间会重新加载该页。与单个文件一样，请在挂载后再显示加载和错误消息。

<!-- end -->

## 删除文件 %{#Deleting-a-file}%

**在 VueFire 3.4 中**，绑定提供了删除方法。 在用于上传和显示文件的同一个绑定上调用 `deleteObject()`。如果文件仍在上传，请先等待上传完成。删除期间，绑定会拒绝对同一文件的上传和重复删除请求。请等待 `deleteObject()` 完成后再上传替换文件。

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

Firebase 确认删除后，VueFire 会清除该文件的 URL、元数据和上传状态。如果删除失败，Promise 会被拒绝，当前值将保留。未选择文件时，调用 `deleteObject()` 不会有任何效果。

**VueFire 3.3.0** 的绑定不提供 `deleteObject`。请从 `firebase/storage` 导入 `deleteObject`，将 Storage 引用传给 `await deleteObject(banner)`。删除期间禁止并发上传，删除成功后从界面中移除该文件。

<!-- next -->

在 `main` 分支（尚未发布）中，`useStorageFile()` 会跟踪 URL 和元数据当前指向的路径。如果两者都已切换到其他文件，随后你在另一个 Vue 应用中删除原文件，第一个应用的水合缓存中可能仍保留原文件的 URL 和元数据。重新选择该文件时，系统会自动重新加载其 URL 和元数据。要更新第一个应用的缓存，请在该应用上下文中创建的绑定中选择原文件。如果该绑定已选中原文件，请调用 `refresh()`。

请协调各客户端的上传时机，等 `deleteObject()` 成功后再替换同一路径下的文件。如果其他客户端在 Firebase 处理删除请求之前上传了新文件，Firebase 可能会将新文件删除。如果上传发生在 Firebase 删除原文件之后、`deleteObject()` 完成之前，VueFire 可能会清除新文件的 URL 和元数据缓存。清除缓存不会删除文件本身。要重新加载该文件，请在选中它的状态下调用 `refresh()`。

<!-- end -->

## 文件元数据 %{#File-metadata}%

使用 `useStorageFile()` 时，切换或删除文件前请等待 `updateMetadata()` 完成。如果后续操作取代了此次更新，即使 Firebase 已保存更改，Promise 也可能解析为 `null`。请选择相关文件并调用 `refresh()` 来检查元数据。

使用 `useStorageFileMetadata()` 读取文件大小、内容类型及其他元数据。它提供了 `refresh()` 和 `update()`，用于显式地进行更改。完整的 `useStorageFile()` 组合式函数同样暴露了 `metadata`。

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
