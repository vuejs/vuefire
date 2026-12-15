---
description: Nuxt で Firebase Storage のバケットを設定し、ブラウザーからファイルをアップロードして、その進捗とダウンロード URL を表示します。
---

# Nuxt での Cloud Storage %{#Cloud-Storage-in-Nuxt}%

Firebase ウェブアプリのバケット名を `vuefire.config.storageBucket` にコピーします。バケット名は `gs://` を付けずに指定してください。モジュールは [Storage のコンポーザブル](./configuration.md#Auto-imports)を自動インポートします。

## ファイルを表示する %{#Display-a-file}%

[Storage エミュレーター](./emulators.md)またはテスト用バケットの `images/banner.jpg` に画像をアップロードします。対象のユーザーにそのオブジェクトの読み取りを許可してください。Vue の `ref` と区別するため、Firebase の `ref` は `storageRef` としてインポートします。

サーバーレンダリングとブラウザーでの最初の読み取りの間に、ファイルが消える可能性があります。サーバーとハイドレーション中には、同じ読み込みメッセージをレンダリングしてください。マウント後、ブラウザーでの読み取りが成功した場合にだけ画像を表示します。失敗した場合は、`refresh()` で新しいリクエストを開始します。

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

## 画像を置き換える %{#Replace-the-image}%

読み取り専用のコンポーネントの代わりに、この例を使います。毎回同じパスに書き込みます。個人のファイルには、サインイン中のユーザーに限定したパスを選び、[Storage のセキュリティルール](https://firebase.google.com/docs/storage/security)で所有権を強制してください。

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

ファイル選択はブラウザーで実行されます。最初のファイルが非公開で、現在のユーザーをブラウザーしか知らない場合は、コンポーネントを [`<ClientOnly>`](./ssr.md#Browser-only-data) の中に置いてください。メタデータとファイルの管理については [Storage のガイド](/ja/guide/storage.md)を参照してください。
