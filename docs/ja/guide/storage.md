---
description: Vue から Firebase Cloud Storage にファイルをアップロードし、進捗を追跡して、ダウンロード URL とファイルのメタデータを表示します。
---

# Firebase Storage %{#Firebase-Storage}%

VueFire を使って、ファイルの表示、アップロードの監視、メタデータの読み取りを行います。Nuxt では、[Nuxt での Cloud Storage](/ja/nuxt/storage.md) に従ってください。

## インストール %{#Installation}%

[Firebase を初期化する](./getting-started.md#Setup)ときに、Firebase ウェブアプリのバケット名を `storageBucket` にコピーします。名前は `gs://` プレフィックスを付けずに、提供されたとおりに指定してください。アクセスが必要なユーザーとパスに合わせて、[Storage のセキュリティルール](https://firebase.google.com/docs/storage/security)を設定します。

## ファイルのアップロード %{#Uploading-Files}%

このコンポーネントは、テスト用バケット内の `images/banner.jpg` を置き換えます。個人のファイルには、ユーザーごとのパスを使ってください。ブラウザーで JPEG を選択するとアップロードが始まります。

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

`uploadProgress` は転送中に 0 から 1 までの値をとります。`uploadTask` は転送が終わるとクリアされます。ダウンロードリンクを表示するのは、`url` を待ってからにしてください。コンポーネントの外でファイルが変更された場合は、`refresh()` を呼び出して URL とメタデータを再取得します。

## ファイルのダウンロード %{#Downloading-Files}%

`useStorageFileUrl()` はリアクティブな URL を提供します。一時的なネットワーク障害でもリクエストの結果が `null` になることがあります。再試行中も取得済みの画像を表示しておきます。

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

`main`（未リリース、VueFire 3.5 で提供予定）では、`pending` と `error` が最新のリクエストの状態を示します。新しいリクエストを開始すると、前のエラーは消去されます。読み取りに失敗した場合、Promise はこれまでどおり `null` で解決されます。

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

`useStorageFileMetadata()` も同じ値を返し、`update()` の状態も反映します。Firebase が変更を拒否すると、`update()` の Promise は拒否されます。`useStorageFile()` では `urlPending`、`urlError`、`metadataPending`、`metadataError` を使います。`uploadError` は引き続きアップロードのエラーを示します。

SSR では、サーバーは `error` をブラウザーに送りません。読み取りに失敗すると、ブラウザーでは `pending` が `true` で始まる場合や、URL もエラーもない状態で始まる場合があります。ハイドレーションの不一致を避けるため、読み込み中やエラーのメッセージはマウント後に表示してください。

<!-- end -->

<!-- next -->

## ファイルの一覧表示 %{#Listing-files}%

`main`（未リリース、VueFire 3.5 で提供予定）では、`useStorageList()` でフォルダー直下のファイルとフォルダーを一覧表示できます。`items` にはファイル、`prefixes` にはフォルダーが、いずれも Storage の参照として入ります。[Storage セキュリティルール](https://firebase.google.com/docs/storage/security)で、対象のフォルダーに対する `list` を許可してください。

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
  <p v-if="mounted && error" role="alert">一覧を読み込めませんでした。</p>
  <button v-if="hasMore" type="button" :disabled="mounted && pending" @click="loadMore()">さらに読み込む</button>
  <button type="button" :disabled="mounted && pending" @click="refresh()">再読み込み</button>
</template>
```

`maxResults` には 1 ページあたりの件数を 1 から 1000 の範囲で指定します。省略した場合は最大 1000 件です。`loadMore()` は次のページを追加し、`hasMore` は次のページがあるかどうかを示します。2 ページ目以降の読み込みに失敗しても、読み込み済みのファイルは表示されたままで、`loadMore()` を呼び出すと再試行できます。最初のページの読み込みに失敗した場合は、`refresh()` を呼び出してください。Firebase がアクセスを拒否した場合、一覧は空になります。

一覧は自動では更新されません。ファイルをアップロードまたは削除した後は `refresh()` を呼び出してください。一覧は最初のページから読み込み直されます。画像を表示するには、各ファイルを子コンポーネントに渡し、その中で `useStorageFileUrl()` を呼び出します。

SSR ではサーバーが最初のページをレンダリングし、ブラウザーがハイドレーション中に再度読み込みます。個別のファイルと同様に、読み込み中やエラーのメッセージはマウント後に表示してください。

<!-- end -->

## ファイルを削除する %{#Deleting-a-file}%

**VueFire 3.4**ではバインディングに削除用のメソッドがあります。 ファイルのアップロードと表示に使っているバインディングで `deleteObject()` を呼び出します。アップロード中の場合は、先に完了を待ってください。削除中は、同じファイルのアップロードや重複する削除リクエストが拒否されます。差し替え用のファイルは `deleteObject()` の完了後にアップロードしてください。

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

Firebase が削除を確認すると、VueFire はファイルの URL、メタデータ、アップロード状態をクリアします。削除に失敗すると Promise は拒否され、現在の値は保持されます。ファイルが選択されていない場合、`deleteObject()` は何もしません。

**VueFire 3.3.0** のバインディングでは `deleteObject` を利用できません。`firebase/storage` から `deleteObject` をインポートし、Storage 参照を渡して `await deleteObject(banner)` を実行します。同時アップロードを防ぎ、削除が成功したら画面からファイルを取り除きます。

<!-- next -->

`main`（未リリース）では、`useStorageFile()` は URL とメタデータが現在参照しているパスを追跡します。両方の参照先を別のファイルに切り替えてから、別の Vue アプリで元のファイルを削除すると、最初のアプリのハイドレーションキャッシュに元の URL とメタデータが残ることがあります。元のファイルを再選択すると、URL とメタデータが自動的に再読み込みされます。最初のアプリのキャッシュを更新するには、そのアプリのコンテキストで作成したバインディングで元のファイルを選択してください。すでに選択されている場合は、そこで `refresh()` を呼び出してください。

同じパスに新しいファイルをアップロードするのは `deleteObject()` が成功してからにするよう、クライアント間でタイミングを調整してください。Firebase が削除リクエストを処理する前に別のクライアントが新しいファイルをアップロードすると、そのファイルが削除される可能性があります。Firebase が元のファイルを削除した後でも、`deleteObject()` が完了する前にアップロードすると、VueFire が新しいファイルの URL とメタデータをキャッシュから消去することがあります。キャッシュの消去でファイル自体が削除されることはありません。再読み込みするには、そのファイルを選択した状態で `refresh()` を呼び出してください。

<!-- end -->

## ファイルのメタデータ %{#File-metadata}%

`useStorageFile()` を使う場合は、ファイルを切り替えたり削除したりする前に `updateMetadata()` の完了を待ってください。別の操作が更新処理に取って代わると、Firebase が変更を保存していても Promise が `null` で解決されることがあります。対象のファイルを選択し、`refresh()` を呼び出してメタデータを確認してください。

サイズ、コンテンツタイプ、その他のメタデータを読み取るには、`useStorageFileMetadata()` を使います。明示的に変更するための `refresh()` と `update()` も公開されています。完全版の `useStorageFile()` コンポーザブルも `metadata` を公開しています。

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
