---
description: VueFire のコンポーザブルで Firebase の各サービスにアクセスし、Vue と Nuxt で Analytics などのブラウザー専用サービスを初期化します。
---

# Firebase サービス %{#Firebase-Services}%

VueFire プラグインで設定された Firebase インスタンスにアクセスするには、コンポーネントのセットアップでサービスのコンポーザブルを呼び出します。Auth を使う場合は、先に [Auth モジュールを有効に](./auth.md)してください。

```vue
<script setup>
import {
  useFirebaseApp,
  useFirebaseAuth,
  useDatabase,
  useFirestore,
  useFirebaseStorage,
  // など
} from 'vuefire'

const firebaseApp = useFirebaseApp()
const auth = useFirebaseAuth()
const database = useDatabase()
const firestore = useFirestore()
const storage = useFirebaseStorage()
</script>
```

これらのコンポーザブルは setup の中で呼び出してください。Nuxt では、[モジュールの自動インポート](/ja/nuxt/configuration.md#Auto-imports)を使って現在のアプリにアクセスします。複数の Firebase アプリを使う場合は、`getFirestore(app)` のように、対象の Firebase アプリを該当する SDK の関数に渡します。

## その他の Firebase サービス %{#Other-Firebase-Services}%

VueFire が対応していないその他のサービスについては、Firebase アプリを第 1 引数に渡して Firebase SDK を直接使ってください。

```vue
<script setup>
import { useFirebaseApp } from 'vuefire'
import { getMessaging } from 'firebase/messaging'

const firebaseApp = useFirebaseApp()
const messaging = getMessaging(firebaseApp)
</script>
```

これを頻繁に使う場合は、専用のコンポーザブルを作成できます。

::: code-group

```ts [composables/firebase-messaging.ts]
import { getMessaging } from 'firebase/messaging'
import { useFirebaseApp } from 'vuefire'

export function useFirebaseMessaging() {
  return getMessaging(useFirebaseApp())
}
```

```vue [MyComponent.vue]
<script setup>
import { useFirebaseMessaging } from '~/composables/firebase-messaging'

const messaging = useFirebaseMessaging()
</script>
```

:::

Messaging や Analytics などのブラウザー専用サービスは、対応しているブラウザー環境で使ってください。たとえば Analytics は、ブラウザーの対応状況を確認したうえで、クライアントのエントリーポイントで初期化します。

```ts
import { getAnalytics, isSupported } from 'firebase/analytics'
import { firebaseApp } from './firebase'

isSupported().then((supported) => {
  if (supported) getAnalytics(firebaseApp)
})
```

## Nuxt %{#Nuxt}%

Analytics などのブラウザー専用サービスには、[Nuxt VueFire を設定](/ja/nuxt/getting-started.md)したうえでクライアントプラグインを使います。このファイルを `app/plugins/analytics.client.ts`（Nuxt 3 では `plugins/analytics.client.ts`）に置いてください。`.client` サフィックスを付けると、プラグインはサーバーレンダリングの対象外になります。

```ts
import { getAnalytics, isSupported } from 'firebase/analytics'

export default defineNuxtPlugin(async () => {
  const app = useFirebaseApp()
  const analytics = (await isSupported()) ? getAnalytics(app) : null
  return { provide: { analytics } }
})
```

クライアントのコードでは `useNuxtApp().$analytics` を読み取ります。イベントを記録する前に、それが利用可能かどうかを確認してください。登録と実行順序については [Nuxt のプラグイン](https://nuxt.com/docs/4.x/guide/directory-structure/app/plugins)を参照してください。
