---
description: 为 Nuxt 配置 Firebase Storage 存储桶，从浏览器上传文件，并显示上传进度和下载 URL。
---

# Nuxt 中的 Cloud Storage %{#Cloud-Storage-in-Nuxt}%

从你的 Firebase Web 应用中复制存储桶名称，填入 `vuefire.config.storageBucket`。存储桶名称不要带 `gs://`。该模块会自动导入 [Storage 组合式函数](./configuration.md#Auto-imports)。

## 显示文件 %{#Display-a-file}%

在 [Storage 模拟器](./emulators.md)或测试存储桶中，上传一张图片到 `images/banner.jpg`，并允许目标用户读取该对象。将 Firebase 的 `ref` 以 `storageRef` 的名称导入，以便与 Vue 的 `ref` 区分开。

在服务端渲染与浏览器首次读取之间，文件可能已经消失了。请在服务端和激活期间渲染相同的加载提示。挂载之后，只有当浏览器读取成功时才显示图片。如果读取失败，`refresh()` 会发起一个新的请求。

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

## 替换图片 %{#Replace-the-image}%

用这个示例代替上面的只读组件。它每次都会写入同一个路径。对于个人文件，请选择一个限定于已登录用户的路径，并在 [Storage 安全规则](https://firebase.google.com/docs/storage/security)中强制校验所有权。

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

文件选择器在浏览器中运行。如果初始文件是私有的，并且只有浏览器知道当前用户，请把该组件放在 [`<ClientOnly>`](./ssr.md#Browser-only-data) 中。关于元数据和文件管理，请参阅 [Storage 指南](/zh/guide/storage.md)。
