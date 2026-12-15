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
const { url, upload, uploadTask, uploadProgress, uploadError } =
  useStorageFile(banner)

async function replaceBanner(event) {
  const file = event.target.files?.[0]
  if (!file) return
  try {
    await upload(file)
  } catch {
    // VueFire は失敗を uploadError で公開する。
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

ファイル選択はブラウザーで実行されます。最初のファイルが非公開で、現在のユーザーをブラウザーしか知らない場合は、コンポーネントを [`<ClientOnly>`](./ssr.md#Browser-only-data) の中に置いてください。メタデータとファイルの管理については [Storage のガイド](/ja/guide/storage.md)を参照してください。
