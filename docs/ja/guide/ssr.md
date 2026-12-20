---
description: Vue でサーバー上で Firebase のデータをレンダリングし、保留中のバインディングを待って、初期状態でクライアントをハイドレーションします。
---

# サーバーサイドレンダリング (SSR) %{#Server-Side-Rendering-SSR-}%

::: tip ヒント
Nuxt を使っていますか？ [Nuxt の SSR ガイド](/ja/nuxt/ssr.md)では、自動ハイドレーション、クエリのキー、サインインが必要なページについて説明しています。以下の手動での統合は、それ以外の Vue 構成向けです。
:::

## VueFire 3.3 でのリクエストの分離 %{#Request-isolation-in-VueFire-3-3}%

リクエストごとに Vue アプリを作成してください。Firebase アプリは共有できますが、保留中の読み取り、初期状態、現在のユーザーはそれぞれの Vue アプリが所有します。バインディングを登録する前に VueFire をインストールしてください。リクエストのデータはモジュールレベルの ref に置かないでください。

手動で統合する場合は、レンダリングの前に `useSSRInitialState(undefined, firebaseApp, app)` を呼び出します。値が入った状態は、フレームワークの安全なシリアライザーでシリアライズしてください。クライアントでは、マウントの前に、復元した状態を `useSSRInitialState(state, firebaseApp, app)` に渡します。コンポーネントのバインディングについては、VueFire がプリフェッチフックを登録します。それ以外のバインディングについては、[保留中の読み取りを待って](#Usage-outside-of-components)ください。

## Vitesse での SSR %{#SSR-with-Vitesse}%

Vue はサーバーレンダリング中にコンポーネントのバインディングを待ちます。どちらの例もクイズのドキュメントを読み取り、プリフェッチフックの登録は VueFire に任せています。

<FirebaseExample>

```vue
<script setup>
import { ref as dbRef } from 'firebase/database'
import { useDatabaseObject, useDatabase } from 'vuefire'

const db = useDatabase()
const quizId = 'first'
const quizResults = useDatabaseObject(dbRef(db, 'quizzes/' + quizId))
</script>
```

```vue
<script setup>
import { doc } from 'firebase/firestore'
import { useDocument, useFirestore } from 'vuefire'

const db = useFirestore()
const quizId = 'first'
const quizResults = useDocument(doc(db, 'quizzes', quizId))
</script>
```

</FirebaseExample>

必要なのは、データをエスケープしてクライアント向けにシリアライズすることと、状態のハイドレーションを扱うことだけです。具体的な方法は SSR に何を使っているかによって異なりますが、[Vitesse テンプレート](https://github.com/antfu/vitesse)を使った次の例と同じような形になるはずです。

`src/modules/vuefire.ts`（または `.js`）ファイルを追加します。

```ts
// src/modules/vuefire.ts
import { initializeApp } from 'firebase/app'
import { VueFire, useSSRInitialState } from 'vuefire'
import type { UserModule } from '~/types'

export const install: UserModule = ({ isClient, initialState, app }) => {
  const firebaseApp = initializeApp({
    // 設定
  })

  app.use(VueFire, { firebaseApp })

  if (isClient) {
    // クライアントでは初期状態を再利用する
    useSSRInitialState(initialState.vuefire, firebaseApp, app)
  } else {
    // サーバーでは、すべてのデータがこのオブジェクトに取得されるようにする
    initialState.vuefire = useSSRInitialState(
      // 初期オブジェクトは `useSSRInitialState` に作成させる
      undefined,
      firebaseApp,
      app,
    )
  }
}
```

VueFire は、コンポーネントのセットアップ内と `app.runWithContext()` の中では現在の Vue アプリを使います。それ以外のコンテキストでは、リクエストの Vue アプリを `useSSRInitialState(state, firebaseApp, app)` と `await usePendingPromises(firebaseApp, app)` に渡してください。Firebase アプリだけを渡す既存の呼び出しも、`WeakRef` のあるランタイムで VueFire を 1 回だけインストールしている場合は引き続き動作します。サーバー上で複数の Vue アプリがその Firebase アプリを共有するようになると、リクエストが混ざるのを防ぐため、VueFire は明示的なアプリか Vue のコンテキストを必要とします。ブラウザーでは、これらの呼び出しは最後にインストールされたアプリを使います。

なお、vite-ssg（Vitesse で使われています）はデフォルトで `JSON.stringify()` を使って状態をシリアライズします。これは高速ですが、`Timestamp`、`GeoPoint`、`Bytes`、`VectorValue`、Firebase 13 の BSON 値といった Firestore の値の型に対応しておらず、さらに**データがユーザー由来の場合**はアプリケーションがいくつかの攻撃にさらされます。これに対処するには、カスタムの `transformState` 関数を使えます。

```ts{6-9,18-22}
// src/main.ts
// https://github.com/Rich-Harris/devalue#usage
import * as devalue from 'devalue'
import { ViteSSG } from 'vite-ssg'
import App from './App.vue'
import {
  devalueCustomParsers,
  devalueCustomStringifiers,
} from 'vuefire'

export const createApp = ViteSSG(
  App,
  { routes },
  ({ app, router, initialState }) => {
    // ...
  },
  {
    transformState(state) {
      return import.meta.env.SSR
        ? devalue.stringify(state, devalueCustomStringifiers)
        : devalue.parse(state, devalueCustomParsers)
    },
  }
)
```

::: tip ヒント
Nuxt プロジェクトでは、[`nuxt-vuefire` プラグイン](../nuxt/ssr.md)がこれを標準で処理します。
:::

ウェブセキュリティは幅広いトピックであり、ここですべてを扱うことはできません。さらに詳しく知るには、次の資料を読むことをおすすめします。

- [vite-ssg での状態のシリアライズ](https://github.com/antfu/vite-ssg#state-serialization)
- [Vue.js における SSR のベストプラクティス](https://vuejs.org/guide/best-practices/security.html#server-side-rendering-ssr)

## Firestore のクライアントバンドルを小さくする %{#Smaller-Firestore-client-bundles}%

<!-- stable -->
VueFire 3.3 では上記のシリアライズ設定をそのまま使用してください。
<!-- end -->

<!-- next -->
**VueFire 3.4（未リリース）以降**で `devalue` のヘルパーを使用する場合は、`vite.config.ts` のプラグインに `VueFireVite()` を追加できます。Vite は本番用クライアントビルドから未使用の Firestore エクスポートを除外します。SDK のエクスポートを特定できない場合は従来の方法で参照します。

```ts
import { defineConfig } from 'vite'
import { VueFireVite } from 'vuefire/vite'

export default defineConfig({
  plugins: [VueFireVite()],
})
```

`nuxt-vuefire` 1.3（未リリース）と VueFire 3.4 を併用すると、Firestore ペイロードが有効な場合に Nuxt がプラグインを自動で追加します。
<!-- end -->

## 手動の SSR キー %{#Manual-SSR-keys}%

VueFire は可能な限り、ドキュメントやコレクションのパスに基づいて SSR キーを自動的に推測します。そのため、**`ssrKey` を手動で指定しなければならない**場面がいくつかあります。

- クエリを使う場合。Firestore のクエリにはパスがなく、Realtime Database のクエリは同じデータに対する他のすべてのクエリと同じパスになります。
- 同じドキュメントを複数回バインドする場合

このような場面では、`useDocument()`、`useCollection()` などの第 2 引数に `ssrKey` を指定します。

<FirebaseExample>

```ts
useDatabaseList(queryRef, { ssrKey: 'my-quiz' })
```

```ts
useCollection(queryRef, { ssrKey: 'my-quiz' })
```

</FirebaseExample>

同じ SSR リクエスト内で同じ Firebase サービスを使う場合は、データソースごとに異なる `ssrKey` を指定してください。例えば、絞り込み条件が異なる 2 つのクエリには `open-quizzes` と `closed-quizzes` を使います。クライアント側でもそれぞれサーバー側と同じキーを使ってください。キーを共有すると、ハイドレーション時に両方のバインディングが同じ結果を受け取ったり、権限エラーで共有の値が削除されたりすることがあります。

<!-- next -->
**VueFire 3.4（未リリース）から**、開発時に SSR の保留中の読み取りで、Firestore 内または Realtime Database 内の異なるデータソースが同じキーを使っていることを検出すると、VueFire が警告を表示します。
<!-- end -->

## コンポーネント外での使用 %{#Usage-outside-of-components}%

[Pinia](https://pinia.vuejs.org) ストアでバインディングを管理する場合は、現在の Promise を返す関数を公開します。クイズを表示する各コンポーネントで同じ読み取りを待てます。`usePendingPromises()` はリクエストの保留リストを空にするので、2 つ目のコンポーネントが早くレンダリングされる可能性があります。

```js
// stores/quiz.js
import { defineStore } from 'pinia'
import { doc } from 'firebase/firestore'
import { useDocument, useFirestore } from 'vuefire'

export const useQuizStore = defineStore('quiz', () => {
  const { data: quiz, promise } = useDocument(doc(useFirestore(), 'quizzes', 'first'))
  return { quiz, waitForQuiz: () => promise.value }
})
```

```vue
<script setup>
import { onServerPrefetch } from 'vue'
import { useQuizStore } from '~/stores/quiz'

const quizStore = useQuizStore()
onServerPrefetch(() => quizStore.waitForQuiz())
</script>
```

推奨されるのは `onServerPrefetch()` を使う方法ですが、[`<Suspense>` を使って](https://vuejs.org/guide/built-ins/suspense.html#suspense) `setup()` の中で `await` を使えるようにする方法もあります。

```vue
<script setup>
import { useQuizStore } from '~/stores/quiz'

const quizStore = useQuizStore()
await quizStore.waitForQuiz()
</script>
```
