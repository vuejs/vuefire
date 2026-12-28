---
description: Firestore のドキュメントやコレクション、Realtime Database のパスを Vue の ref にバインドし、ソースを切り替えたりリスナーを停止したりします。
---

# リアルタイムデータ %{#Realtime-Data}%

VueFire は Firebase のソースを Vue の ref にバインドします。コンポーネントのセットアップ中にコンポーザブルを呼び出し、その ref をテンプレートで使えば、リスナーの管理は VueFire に任せられます。[Nuxt では自動インポートを使えます](/ja/nuxt/realtime-data.md)。コンポーネントオプションについては [Options API](./options-api-realtime-data.md) を参照してください。

| ソース | リスト | 単一のレコード |
| --- | --- | --- |
| Firestore | `useCollection()` | `useDocument()` |
| Realtime Database | `useDatabaseList()` | `useDatabaseObject()` |

## 宣言的なリアルタイムデータ %{#Declarative-realtime-data}%

まずは [Vue のセットアップ](./getting-started.md)から始めてください。これらの例では同じ `todos` リストを使います。コードの上にあるアイコンでデータベースを切り替えられます。以降のコード片では、対応する `db` と SDK のインポートがスコープ内にあることを前提としています。

<FirebaseExample>

```vue
<script setup>
import { ref as dbRef } from 'firebase/database'
import { useDatabase, useDatabaseList, useDatabaseObject } from 'vuefire'

const db = useDatabase()
const todos = useDatabaseList(dbRef(db, 'todos'))
const first = useDatabaseObject(dbRef(db, 'todos/first'))
</script>

<template>
  <p>{{ todos.length }} todos</p>
  <p v-if="first">{{ first.text }}</p>
</template>
```

```vue
<script setup>
import { collection, doc } from 'firebase/firestore'
import { useCollection, useDocument, useFirestore } from 'vuefire'

const db = useFirestore()
const todos = useCollection(collection(db, 'todos'))
const first = useDocument(doc(db, 'todos', 'first'))
</script>

<template>
  <p>{{ todos.length }} todos</p>
  <p v-if="first">{{ first.text }}</p>
</template>
```

</FirebaseExample>

ここでの `first` はリテラルのキーまたはドキュメント ID であり、リストの順序とは関係ありません。返されたデータは読み取り専用として扱ってください。データの並べ替えや絞り込みには[クエリ](./querying.md)を、変更の保存には [Firebase の書き込み](./writing-data.md)を使います。

### Firestore データベースの選択 %{#Choose-a-Firestore-database}%

`useFirestore()` は、VueFire に設定した Firebase アプリのデータベース `(default)` を返します。文字列を渡すと、その名前のアプリを選択します。例えば、`useFirestore('shop')` は `shop` というアプリのデフォルトのデータベースを返します。

<!-- next -->
`main`（未リリース、VueFire 3.5 で提供予定）では、`databaseId` でデータベースを名前で指定できます。

名前付きデータベースには `firebase@9.23.0` 以降を使ってください。Firestore エミュレータを使う場合は、データを読み書きする前に、データベースのインスタンスごとに `connectFirestoreEmulator()` を呼び出してください。

VueFire は名前付きデータベースごとにハイドレーションを行います。同じ SSR リクエスト内では、異なる Firebase アプリのデフォルトデータベースが `state.f` を共有します。2 つのアプリが同じパスを読み取る場合は、ハイドレーション時に正しい値を取得できるよう、バインディングごとに異なる `ssrKey` を指定してください。サーバーとブラウザでは同じキーを使用してください。

`usePendingPromises()` の結果を `Map` に変換する場合は、名前付きデータベースでも異なるキーを使用してください。そうしないと、以下の両方のコレクションでキーが `todos` になり、2 番目のエントリが最初のエントリを上書きします。

```js
const db = useFirestore()
const archive = useFirestore({ databaseId: 'archive' })
const todos = useCollection(collection(db, 'todos'), {
  ssrKey: 'todos:current',
})
const archivedTodos = useCollection(collection(archive, 'todos'), {
  ssrKey: 'todos:archive',
})
```

初期化済みの Firebase アプリ `shop` のデータベース `archive` を使うには、`useFirestore({ appName: 'shop', databaseId: 'archive' })` を呼び出します。

SSR を使う場合は、サーバー用とブラウザー用のバンドルを同時にデプロイしてください。ページで名前付きデータベースを使うと、古いバージョンの VueFire クライアントはデフォルトのデータベースを含むすべての Firestore データを再取得します。

SSR を手動で実装する場合は、シリアライズする前に `Object.keys(state.f)` でデフォルトのデータベースのデータを絞り込めます。古いクライアントでもページを読み込む可能性がある場合は、絞り込み後に `state.databases ? { ...state, f: {} } : state` を `devalue` に渡してください。これで古いクライアント用のキャッシュが空になります。`main` の Nuxt モジュールではこの処理が自動的に行われます。
<!-- end -->

<!-- next -->
### ID でドキュメントを参照する %{#Look-up-documents-by-ID}%

`main`（未リリース、VueFire 3.5 で提供予定）では、`useCollectionMap()` を使うと、Firestore のコレクションやクエリを、ドキュメント ID をキーとするオブジェクトとしてバインドできます。ID でドキュメントを参照する場合に使ってください。

```vue
<script setup>
import { collection } from 'firebase/firestore'
import { useCollectionMap, useFirestore } from 'vuefire'

const todos = useCollectionMap(collection(useFirestore(), 'todos'))
</script>

<template>
  <p v-if="todos.first">{{ todos.first.text }}</p>
  <ul>
    <li v-for="(todo, id) in todos" :key="id">{{ todo.text }}</li>
  </ul>
</template>
```

オプションは `useCollection()` と同じで、`pending`、`error`、`promise`、`stop` も同じように使えます。`promise` はこのオブジェクトで解決されます。ドキュメントが追加、変更、削除されると、VueFire は新しいオブジェクトを作成します。コレクションのコンバーターが例外を投げると、バインディングは `error` を設定し、更新を停止します。

存在しない ID の値は `undefined` になるため、フィールドを読み取る前にドキュメントがあるか確認してください。このオブジェクトにはプロトタイプがありません。`constructor` のような ID が組み込みのメンバーを指すことはなく、`todos.hasOwnProperty()` のようなメソッドもありません。ドキュメントの有無は `id in todos` で確認できます。

JavaScript は `42` のような配列インデックスを先頭に数値順で並べます。`01` など、それ以外の ID はクエリの順序に従います。順序が重要な場合は `useCollection()` を使ってください。

コレクショングループのクエリでは、同じ ID のドキュメントが複数返ることがあります。オブジェクトにはクエリの順序で最後のものだけが残り、開発中は VueFire が警告を表示します。すべて残すには `useCollection()` を使ってください。

SSR では、`useCollection()` と同じように、クエリに `ssrKey` を指定してください。1 つのページで、両方のコンポーザブルが同じソースをバインドできます。`usePendingPromises()` の結果では、このオブジェクトのキーは末尾が `//map` になります。 キーの衝突を防ぐため、独自の `ssrKey` の末尾には `//map` を付けないでください。`target` を指定する場合は、`__v_raw` などの ID を Vue がそのまま扱えるように `shallowRef()` を使ってください。
<!-- end -->

### 購読の切り替え %{#Switch-subscriptions}%

ソースが変わる可能性がある場合は、ゲッター、computed ref、または `shallowRef` を渡します。ソースがまだない間は `null` を返してください。たとえば、[Authentication を有効にして](./auth.md)、サインイン中のユーザーの連絡先を監視できます。

<FirebaseExample>

```js
import { useCurrentUser } from 'vuefire'

const user = useCurrentUser()
const contacts = useDatabaseList(
  () =>
    user.value ? dbRef(db, 'users/' + user.value.uid + '/contacts') : null,
  // ソースが変わったら、前のユーザーの連絡先をクリアする
  { reset: true }
)
```

```js
import { useCurrentUser } from 'vuefire'

const user = useCurrentUser()
const contacts = useCollection(
  () =>
    user.value ? collection(db, 'users', user.value.uid, 'contacts') : null,
  // ソースが変わったら、前のユーザーの連絡先をクリアする
  { reset: true }
)
```

</FirebaseExample>

ユーザーが変わると、VueFire は前のリスナーを停止します。デフォルトでは、ソースが `null` になった場合でも、新しいソースが読み込まれるまでデータは最後の値を保持します。`reset: true` オプションを指定するとデータがすぐにクリアされるため、サインアウト後に前のユーザーのデータが画面に残りません。元のレコードは Firebase セキュリティルールで保護してください。

### 購読の状態 %{#Subscription-state}%

バインディングを分割代入すると、初回の読み込み状態、エラー、現在の読み取りの Promise にアクセスできます。

```js
const { data: todos, pending, error, promise } = useCollection(
  collection(db, 'todos')
)
```

空のリストを表示する前に、テンプレートで `pending` と `error` を使ってください。JavaScript では、`promise.value` を await すると現在の結果を取得できます。これらの追加プロパティは列挙不可なので、名前を指定して分割代入してください。`{ ...todos }` のようなスプレッドでは含まれません。

**VueFire 3.4 以降**、クライアント側で Firestore が `permission-denied` または `unauthenticated` を返した後、同じ Firestore インスタンスで同じドキュメントやクエリを再びバインドすると、VueFire はサーバーの確認を待ってからデータを表示します。オフラインではこの購読は保留のままになり、`once: true` による読み取りは失敗します。他のデータソースは引き続きキャッシュを利用できます。VueFire はアクセス拒否をメモリ内にのみ記録し、Firestore のキャッシュは変更しません。 VueFire はデータコンバーターを除外し、ドキュメントはパスで、クエリは `queryEqual()` で比較します。

この保護は VueFire がエラーを受け取った後の直接のバインドに適用されます。別のドキュメント内で展開された参照やアプリが保持する値は対象外です。ソースの切り替え時に前の値を消去するには `reset: true` を指定してください。

### データを一度だけ取得する %{#Fetching-data-once}%

データを _一度だけ_ 取得するには、[`once`](/api/vuefire/interfaces/UseDocumentOptions.html#once) オプションを渡します。ドキュメントやコレクションの取得が完了すると、購読は自動的に破棄されます。

<FirebaseExample>

```ts{5,8}
import { useDatabaseList, useDatabaseObject } from 'vuefire'
import { ref as dbRef } from 'firebase/database'

const todos = useDatabaseList(dbRef(db, 'todos'), {
  once: true,
})
const someTodo = useDatabaseObject(dbRef(db, 'todos/someId'), {
  once: true,
})
```

```ts{5,8}
import { useCollection, useDocument } from 'vuefire'
import { collection, doc } from 'firebase/firestore'

const todos = useCollection(collection(db, 'todos'), {
  once: true,
})
const someTodo = useDocument(doc(collection(db, 'todos'), 'someId'), {
  once: true,
})
```

</FirebaseExample>

## サブコレクション（Firestore のみ） %{#Subcollections-Firestore-only-}%

ドキュメントを読み取っても、そのサブコレクションは読み込まれません。すべてのチケットをコメント付きで表示するには、親コンポーネントで `tickets` をバインドし、チケットごとに、自分の `comments` サブコレクションをバインドする子コンポーネントを用意します。

```vue
<!-- TicketList.vue -->
<script setup>
import { collection } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'
import TicketComments from './TicketComments.vue'

const db = useFirestore()
const tickets = useCollection(collection(db, 'tickets'))
</script>

<template>
  <ul>
    <li v-for="ticket in tickets" :key="ticket.id">
      {{ ticket.title }}
      <TicketComments :ticket-id="ticket.id" />
    </li>
  </ul>
</template>
```

```vue
<!-- TicketComments.vue -->
<script setup>
import { collection } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

const props = defineProps({ ticketId: { type: String, required: true } })

const db = useFirestore()
const comments = useCollection(() =>
  collection(db, 'tickets', props.ticketId, 'comments')
)
</script>

<template>
  <ul>
    <li v-for="comment in comments" :key="comment.id">{{ comment.text }}</li>
  </ul>
</template>
```

子コンポーネントはそれぞれ独自のリスナーを開き、アンマウントされると停止します。チケットが多い場合は、`v-if` などを使って、コメントを表示する箇所だけで `TicketComments` をレンダリングしてください。

手動で [SSR](./ssr.md) を行う場合は、データのシリアライズと復元の際に列挙不可の `id` を保持してください。`TicketComments` はハイドレーション時に `ticket.id` を必要とします。`nuxt-vuefire` は自動で保持します。

すべてのコメントを一度に取得したい場合は、[コレクショングループクエリ](https://firebase.google.com/docs/firestore/query-data/queries#collection-group-query)で、`comments` という名前のすべてのコレクションを読み取れます。

```js
import { collectionGroup } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

const db = useFirestore()
const allComments = useCollection(collectionGroup(db, 'comments'), {
  ssrKey: 'all-comments',
})
```

結果にはチケット ID が含まれません。各コメントに保存するか、[ドキュメントの `ref`](#Document-s-ref-Firestore-only-) を保持して `comment.ref?.parent.parent?.id` を読み取ってください。セキュリティルールでは `match /{path=**}/comments/{commentId}` ブロックでこのクエリを許可する必要があります。絞り込みや並べ替えには、コレクショングループのインデックスが必要です。親の ID をチケット ID として扱えるのは、パスが `tickets/{ticketId}/comments/{commentId}` の場合です。ルートのコメントには親ドキュメントがありません。

## VueFire による追加機能 %{#VueFire-additions}%

VueFire は、扱いやすくするためにデータのスナップショットにいくつかのプロパティを追加します。

### ドキュメントの `id` %{#Document-s-id}%

デフォルトでは、VueFire はドキュメント ID またはデータベースのキーを列挙不可の `id` として追加します。スプレッド構文ではこの新しいプロパティは省略されます。保存済みのオブジェクトに列挙可能な `id` がある場合、VueFire は値を置き換え、スプレッド構文でも `id` が残ります。Realtime Database のプリミティブ値では `{ $value, id }` の両方のフィールドが残ります。書き戻すフィールドを明示的に選択してください。

<FirebaseExample>

```js
this.user.id // -KguCoSMemQZw3JD6EPh
// id は列挙不可
Object.keys(this.user).includes('id') // false

// 元は `key` 属性から来ている
dbRef(db, 'users/-KguCoSMemQZw3JD6EPh').key // '-KguCoSMemQZw3JD6EPh'
// 詳しくは https://firebase.google.com/docs/reference/js/database.datasnapshot.md#datasnapshotkey を参照
```

```js
this.user.id // jORwjIykFn1NmkdzTkhU
// id は列挙不可
Object.keys(this.user).includes('id') // false

// 元は `id` 属性から来ている
doc(collection(db, 'users'), 'jORwjIykFn1NmkdzTkhU').id // 'jORwjIykFn1NmkdzTkhU'
// 詳しくは https://firebase.google.com/docs/reference/js/firestore_.documentreference.md#documentreferenceid を参照
```

</FirebaseExample>

この挙動は [`serialize`/`converter` オプション](./global-options.md#Custom-serialize-converter)でカスタマイズできます。どちらの場合も、**VueFire が正しく動作するには `id` プロパティを残しておく必要があります**。

### ドキュメントの `ref`（Firestore のみ） %{#Document-s-ref-Firestore-only-}%

ドキュメントの更新や削除は、たいてい `id` があれば十分です。

```js
updateDoc(doc(db, 'todos', todo.id), { done: true })
```

コレクショングループの結果のように、コードがコレクションを知らない場合は、コンバーターで参照を追加します。

```ts
import {
  collection,
  type DocumentReference,
  type FirestoreDataConverter,
  updateDoc,
} from 'firebase/firestore'
import { markRaw } from 'vue'
import { useCollection, useFirestore } from 'vuefire'

interface Todo {
  text: string
  done: boolean
  readonly id: string
  readonly ref?: DocumentReference
}

const converter: FirestoreDataConverter<Todo> = {
  toFirestore: (todo) => todo,
  fromFirestore(snapshot, options) {
    // VueFire がデフォルトで追加する `id` と同じく列挙不可にする
    return Object.defineProperties(snapshot.data(options), {
      id: { value: snapshot.id },
      ref: { value: markRaw(snapshot.ref) },
    }) as Todo
  },
}

const source = collection(useFirestore(), 'todos').withConverter(converter)
const todos = useCollection(source)

async function complete(todo: Todo) {
  if (!todo.ref) return false
  await updateDoc(todo.ref, { done: true })
  return true
}
```

- `markRaw()` は外さないでください。これがないと、バインディングから `todo.ref` を読み取ると `TypeError` になります。
- プロパティは列挙不可のままにしてください。VueFire は列挙可能な参照を[ネストされた参照](#References-Firestore-only-)として扱い、書き込みを行うとドキュメントに保存されます。`{ ...todo }` のようなスプレッド構文では `ref` は省略されます。
- ドキュメントにすでに `ref` フィールドがある場合は、別の名前を選んでください。
- `withConverter()` はそのソースのドキュメントに適用されます。独自のコンバーターを持たないネストされた参照には[グローバルコンバーター](./global-options.md#Custom-serialize-converter)が使われるため、それらにも `ref` を付けるには `globalFirestoreOptions.converter` を設定してください。
- [SSR](./ssr.md) では、`ref` はサーバー上にはありますが、シリアライズされません。ハイドレーション後、`pending` が `false` でも、クライアントがデータを受け取るまで `todo.ref` は `undefined` のままです。イベントハンドラーで `todo.ref` を確認し、`complete()` が `false` を返した場合は再試行を促してください。テンプレートでは `ref` を使わないでください。

### GeoPoint（Firestore のみ） %{#GeoPoints-Firestore-only-}%

VueFire は Firestore の [GeoPoint](https://firebase.google.com/docs/reference/js/firestore_.geopoint) インスタンスをそのまま保持します。`location` フィールドを持つドキュメントであれば、ドキュメントの読み込み後に `city.value.location.latitude` と `city.value.location.longitude` を読み取れます。

### タイムスタンプ（Firestore のみ） %{#Timestamps-Firestore-only-}%

Firestore の [Timestamp](https://firebase.google.com/docs/reference/js/firestore_.timestamp) を JavaScript の Date に変換するには、`event.value.date.toDate()` を使います。先にドキュメントとフィールドが存在することを確認してください。VueFire はデフォルトで、保留中のサーバータイムスタンプを推定値で表します（`snapshotOptions: { serverTimestamps: 'estimate' }`）。`snapshotOptions` を変更した場合や、スナップショットオプションを無視するコンバーターを使った場合は、`null` になることがあります。両方のデータベースについては[タイムスタンプの書き込み](./writing-data.md#Server-timestamps)を参照してください。

### 参照（Firestore のみ） %{#References-Firestore-only-}%

Firestore では[ネストされた参照](https://firebase.google.com/docs/firestore/manage-data/structure-data)を保存できます。これは、ドキュメント内にある別のドキュメントへのポインターと考えることができます。VueFire は、コレクションやドキュメント内で見つかった参照を自動的にバインドします。これはネストされた参照（バインドされた参照の中で見つかった参照）にも適用されます。デフォルトでは、VueFire はその階層（2 階層のネスト）で止まりますが、`maxRefDepth` で変更できます。

_ドキュメント_ を持つ _ユーザー_ がいて、そのドキュメントを他の _ユーザー_ が閲覧しているとします。たとえば **users/1** は次のようになります。

```js
{
  name: 'Claire',
  documents: [
    // ドキュメントは別の場所に保存されている。ここでは参照だけを保持している
    doc(collection(db, 'documents'), 'gift-list'),
  ],
}
```

上の例では、`documents` は参照の配列です。`gift-list` で識別されるドキュメントを見てみましょう。

```js
{
  content: '...',
  sharedWith: [
    doc(collection(db, 'users'), '2'),
    doc(collection(db, 'users'), '3'),
  ]
}
```

`sharedWith` も参照の配列ですが、こちらの参照先はユーザーです。ユーザーもドキュメントへの参照を持っているため、ネストされた参照をすべて自動的にバインドすると、無限にメモリーを消費するバインディングになりかねません。デフォルトでは、VueFire で `users/1` をバインドすると、次のような結果になります。

```js
{
  name: 'Claire',
  documents: [
    {
      content: '...',
      sharedWith: [
        {
          name: 'Chris',
          documents: [
            'documents/chris-todo-list',
          ]
        },
        {
          name: 'Leon',
          documents: [
            'documents/leon-todo-list',
            'documents/leon-book',
          ],
        },
      ],
    },
  ],
}
```

`documents.sharedWith.documents` は文字列の配列になります。これらの文字列は実際には _パス_ で、`doc(db, 'documents/leon-book')` のように `doc()` に渡すと、ドキュメントへの実際の参照を取得できます。参照ではなく文字列になっているので、VueFire でバインドしたドキュメントをプレーンテキストとして表示できます。

この挙動は [`maxRefDepth` オプション](/api/vuefire/interfaces/UseDocumentOptions.html#maxRefDepth)を指定してカスタマイズできます。

```js
// maxRefDepth のデフォルト値 2 を上書きする
useDocument(doc(db, 'users/1'), { maxRefDepth: 1 })
```

[データの書き込み](./writing-data.md)セクションの[データベースへの参照の書き込み](./writing-data.md#References)も参照してください。

<!-- next -->
`main`（未リリース、VueFire 3.5 で提供予定）では、`waitForRefs: true` を指定すると、参照の読み込みが終わってからドキュメントを表示できます。

デフォルトでは、ドキュメントは届いた時点で表示され、読み込み中の参照はパスのままになります。`waitForRefs` を指定すると、読み込みの途中でパスが表示されなくなります。

```js
useDocument(doc(db, 'users/1'), { waitForRefs: true })
```

- 最初の読み込みでは、ドキュメントと参照がそろうまで `useDocument()` の ref は `undefined` のままです。それまで `pending` は `true` です。
- 別のドキュメントに切り替えたときや、変更で参照が追加または差し替えられたときは、新しい内容がそろうまで ref は前の内容を保持します。同じドキュメントへの変更では、`pending` は `false` のままです。ドキュメントを切り替えるときに ref をすぐに空にするには、`reset: true` を指定してください。
- サーバーサイドレンダリングの後は、ブラウザーで参照が読み込み直されるまで、ハイドレーションされたデータが表示されたままになります。

参照先の初回の読み取りや変換に失敗しても、参照をパスのままにしてドキュメントを読み込めます。参照先のドキュメントが存在しない場合は、参照が `null` になります。2 回目以降の読み取りや変換に失敗した場合、参照は直前の値を保持します。ただし、アクセスが拒否された場合や、参照先のドキュメントが自身の参照の読み込みを待っているときに失敗した場合、VueFire は値をパスに置き換えます。アクセスが拒否されると、待機中の親ドキュメントは新しい内容がそろうまで `null` になります。それ以外の理由で VueFire が進行中の更新を破棄した場合、待機中の親ドキュメントが `null` になるのは、以前のバージョンの該当パスにオブジェクトがあるときだけです。

通常と同様に、失敗するとすぐに `error` が設定され、未解決の `promise` は拒否されます。このとき、ほかの参照が読み込み中でも `pending` は `false` になります。

新しいバージョンで参照が削除または差し替えられると、VueFire はすぐに以前の参照の監視を停止します。その後でアクセス権が取り消されても、新しいバージョンが読み込まれるまで以前の参照のデータが表示され続けることがあります。

`maxRefDepth` より深い参照はパスのままです。このオプションは `useDocument()` と、ドキュメントに対する `$firestoreBind()` で使えます。コレクションの動作は変わりません。コレクションの最初の読み込みには `wait` があります。すべてのドキュメントで有効にするには、`globalFirestoreOptions.waitForRefs = true` を設定します。
<!-- end -->

### プリミティブ値（Database のみ） %{#Primitive-values-Database-only-}%

Realtime Database では、文字列、数値、真偽値などのプリミティブ値を _push_ できます。プリミティブ値を含むデータベースの ref に対して `useDatabaseList()` を呼び出すと、**得られる値が少し異なります**。値の配列ではなく、**`$value` と `id` プロパティを持つ**オブジェクトの配列になります。これは、値の追加、更新、削除を行うために、VueFire が各値のキーを追跡する必要があるためです。

```js
import { ref as databaseRef, push } from 'firebase/database'

const numbersRef = databaseRef(db, 'numbers')
// いくつか数値を追加する
push(numbersRef, 24)
push(numbersRef, 7)
push(numbersRef, 10)

const numberList = useDatabaseList(numbersRef)
// [{ $value: 24, id: '...' }, { $value: 7, id: '...' }, { $value: 10, id: '...' }]
// 順序は異なる場合がある
```

## TypeScript %{#TypeScript}%

型を指定するには、各コンポーザブル関数を使うときにジェネリック型を渡すだけです。

<FirebaseExample>

```ts
const contacts = useDatabaseList<Contact>(dbRef(db, 'contacts'))
const settings = useDatabaseObject<Settings>(dbRef(db, 'settings/someId'))
```

```ts
const contacts = useCollection<Contact>(collection(db, 'contacts'))
const settings = useDocument<Settings>(
  doc(collection(db, 'settings'), 'someId')
)
```

</FirebaseExample>

型注釈が役立つのはコンパイル時だけです。Firestore のドキュメントを読み取るときにフィールドを検証するには、`withConverter()` を使ってください。

### Firestore の `.withConverter()` %{#Firestore-withConverter-}%

<!-- stable -->

VueFire 3.4（安定版）では、リアルタイムに監視するコレクションのコンバーターで例外が発生すると、初回のスナップショットが中断され、バインディングが保留状態のままになることがあります。

<!-- end -->

<!-- next -->

リアルタイムに監視するコレクションのコンバーターでは、例外を投げないようにしてください。`main`（未リリース、VueFire 3.5 で提供予定）では、例外が発生すると `error` が設定されてバインディングが停止するため、無効なドキュメントが 1 件あるだけでコレクション全体の更新が止まります。

<!-- end -->

この例では、テキストがない、または無効な場合は `Untitled todo` を表示し、真偽値の `true` だけを完了として扱います。これらのデフォルト値は表示されるデータにのみ適用され、保存されているドキュメントは変更しません。

```ts
import { collection, type FirestoreDataConverter } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

interface Todo {
  readonly id: string
  text: string
  done: boolean
}

const converter: FirestoreDataConverter<Todo> = {
  toFirestore: ({ id, ...fields }) => fields,
  fromFirestore(snapshot, options) {
    const data = snapshot.data(options)
    const todo = {
      id: snapshot.id,
      text: typeof data.text === 'string' ? data.text : 'Untitled todo',
      done: data.done === true,
    }
    // VueFire のデフォルトと同じく、ドキュメント ID を列挙不可にしておく
    return Object.defineProperty(todo, 'id', { enumerable: false, writable: false })
  },
}

const source = collection(useFirestore(), 'todos').withConverter(converter)
const todos = useCollection(source)
```

[SSR](./ssr.md) では、シリアライズ可能なプレーンなデータを返してください。VueFire 3.3 以降では、ネストされたクラスインスタンスはメソッドを保持しますが、VueFire はその中のドキュメント参照をたどりません。Realtime Database では、代わりに[シリアライザー](./global-options.md)を使います。
