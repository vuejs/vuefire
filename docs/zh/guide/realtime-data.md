---
description: 将 Firestore 文档和集合或 Realtime Database 路径绑定到 Vue ref，切换数据源并停止监听器。
---

# 实时数据 %{#Realtime-Data}%

VueFire 会把一个 Firebase 数据源绑定到一个 Vue ref。在组件 setup 期间调用组合式函数，在模板中使用这个 ref，监听器则交给 VueFire 管理。[Nuxt 用户可以使用自动导入](/zh/nuxt/realtime-data.md)。如需使用组件选项，请参阅[选项式 API](./options-api-realtime-data.md)。

| 数据源 | 列表 | 单条记录 |
| --- | --- | --- |
| Firestore | `useCollection()` | `useDocument()` |
| Realtime Database | `useDatabaseList()` | `useDatabaseObject()` |

## 声明式实时数据 %{#Declarative-realtime-data}%

请先完成 [Vue 的配置](./getting-started.md)。这些示例使用同一个 `todos` 列表。使用代码上方的图标可以切换数据库。后续的代码片段都假设作用域中已经有对应的 `db` 和 SDK 导入。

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

这里的 `first` 是一个字面量键名或文档 ID，与列表顺序无关。请将返回的数据视为只读。使用[查询](./querying.md)对数据进行排序或筛选，使用 [Firebase 写入操作](./writing-data.md)保存更改。

### 选择 Firestore 数据库 %{#Choose-a-Firestore-database}%

`useFirestore()` 返回在 VueFire 中配置的 Firebase 应用的 `(default)` 数据库。传入字符串时，字符串表示应用名称。例如，`useFirestore('shop')` 返回名为 `shop` 的应用的默认数据库。

<!-- next -->
在 `main` 分支上（尚未发布，计划在 VueFire 3.5 中提供），可以通过 `databaseId` 按名称选择数据库。

使用命名数据库时，请使用 `firebase@9.23.0` 或更高版本。如果使用 Firestore 模拟器，请在读写数据之前为每个数据库实例调用 `connectFirestoreEmulator()`。

VueFire 会分别对各个命名数据库进行水合。在同一次 SSR 请求中，不同 Firebase 应用的默认数据库共享 `state.f`。如果两个应用读取相同的路径，请为每个绑定指定不同的 `ssrKey`，以便在水合时获取正确的值。请在服务端和浏览器中使用相同的键。

如果将 `usePendingPromises()` 的结果转换为 `Map`，即使使用命名数据库，也要使用不同的键。否则，下面两个集合的键都是 `todos`，第二个条目会覆盖第一个条目。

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

如果已初始化名为 `shop` 的 Firebase 应用，请调用 `useFirestore({ appName: 'shop', databaseId: 'archive' })` 访问该应用的 `archive` 数据库。

使用 SSR 时，请同时部署服务端和浏览器端的代码包。如果页面使用了具名数据库，旧版 VueFire 客户端会重新获取 Firestore 数据，包括默认数据库中的数据。

手动实现 SSR 时，可以在序列化之前使用 `Object.keys(state.f)` 筛选默认数据库中的数据。如果旧版客户端仍可能加载该页面，请在筛选后将 `state.databases ? { ...state, f: {} } : state` 传给 `devalue`，以便将旧版客户端的缓存留空。`main` 分支上的 Nuxt 模块会自动完成这一步。
<!-- end -->

<!-- next -->
### 按 ID 查找文档 %{#Look-up-documents-by-ID}%

在 `main` 分支上（尚未发布，计划在 VueFire 3.5 中提供），`useCollectionMap()` 可以将 Firestore 集合或查询绑定为以文档 ID 为键的对象。当代码需要按 ID 查找文档时，可以使用它。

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

它接受与 `useCollection()` 相同的选项，也提供相同的 `pending`、`error`、`promise` 和 `stop` 属性，其中 `promise` 解析为这个对象。当文档被添加、修改或删除时，VueFire 会创建一个新对象。如果集合的转换器抛出异常，绑定会设置 `error` 并停止更新。

不存在的 ID 对应 `undefined`，因此读取字段前请先确认文档存在。这个对象没有原型。`constructor` 这样的 ID 不会访问到内置成员，`todos.hasOwnProperty()` 这样的方法也不存在。可以用 `id in todos` 检查某个文档是否存在。

JavaScript 会先按数值顺序列出 `42` 这样的数组索引。包括 `01` 在内的其他 ID 按查询顺序排列。如果顺序很重要，请使用 `useCollection()`。

集合组查询可能返回多个 ID 相同的文档。对象只保留查询顺序中的最后一个，VueFire 会在开发环境中发出警告。如果需要保留全部文档，请使用 `useCollection()`。

使用 SSR 时，和 `useCollection()` 一样，请为查询指定 `ssrKey`。两个组合式函数可以在同一页面上绑定同一个数据源。在 `usePendingPromises()` 的结果中，这些对象的键以 `//map` 结尾。 为避免冲突，自定义 `ssrKey` 时请勿以 `//map` 结尾。如果指定了 `target`，请使用 `shallowRef()`，以便 Vue 保留 `__v_raw` 这样的 ID。
<!-- end -->

### 切换订阅 %{#Switch-subscriptions}%

当数据源可能变化时，请传入一个 getter、一个计算属性 ref 或一个 `shallowRef`。在没有可用数据源时返回 `null`。例如，[启用身份验证](./auth.md)并监听已登录用户的联系人。

<FirebaseExample>

```js
import { useCurrentUser } from 'vuefire'

const user = useCurrentUser()
const contacts = useDatabaseList(
  () =>
    user.value ? dbRef(db, 'users/' + user.value.uid + '/contacts') : null,
  // 数据源变化时清除上一个用户的联系人
  { reset: true }
)
```

```js
import { useCurrentUser } from 'vuefire'

const user = useCurrentUser()
const contacts = useCollection(
  () =>
    user.value ? collection(db, 'users', user.value.uid, 'contacts') : null,
  // 数据源变化时清除上一个用户的联系人
  { reset: true }
)
```

</FirebaseExample>

当用户发生变化时，VueFire 会停止之前的监听器。默认情况下，数据会保留最后一次的值，直到新的数据源加载完成，即使数据源变为 `null` 也是如此。`reset: true` 选项会立即清除数据，这样在退出登录后，上一个用户的数据就不会继续留在屏幕上。请使用 Firebase 安全规则保护底层记录。

### 订阅状态 %{#Subscription-state}%

对绑定进行解构，即可访问初始加载状态、错误以及当前读取操作的 promise。

```js
const { data: todos, pending, error, promise } = useCollection(
  collection(db, 'todos')
)
```

在显示空列表之前，先在模板中使用 `pending` 和 `error`。在 JavaScript 中，可以 await `promise.value` 来获取当前结果。这些额外的属性是不可枚举的，因此请按名称解构它们。像 `{ ...todos }` 这样的展开操作会忽略它们。

**从 VueFire 3.4 开始**，在客户端，如果 Firestore 返回 `permission-denied` 或 `unauthenticated`，在同一个 Firestore 实例中重新绑定同一文档或查询时，VueFire 会等到服务器确认后再显示数据。离线时，该订阅会一直处于等待状态，使用 `once: true` 的读取会失败。其他数据源仍可使用缓存。VueFire 仅在内存中记录拒绝访问的状态，并保留 Firestore 缓存。 VueFire 按路径比较文档，使用 `queryEqual()` 比较查询，忽略数据转换器。

此保护仅适用于 VueFire 收到错误后的直接绑定，不涵盖在其他文档中展开的引用或应用自行保留的值。若要在切换数据源时清除之前的值，请使用 `reset: true`。

### 只获取一次数据 %{#Fetching-data-once}%

如果只想获取数据*一次*，请传入 [`once`](/api/vuefire/interfaces/UseDocumentOptions.html#once) 选项。一旦文档或集合被完整获取，它就会自动销毁订阅：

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

## 子集合（仅限 Firestore） %{#Subcollections-Firestore-only-}%

读取文档时并不会读取它的子集合。要显示每个工单及其评论，请在父组件中绑定 `tickets`，并为每个工单使用一个子组件，由它绑定自己的 `comments` 子集合。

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

每个子组件都会打开自己的监听器，并在卸载时停止它。如果工单很多，请只在需要显示评论的地方渲染 `TicketComments`，例如用 `v-if` 控制。

手动配置 [SSR](./ssr.md) 时，请在序列化和还原数据时保留不可枚举的 `id`。`TicketComments` 在水合时需要 `ticket.id`。`nuxt-vuefire` 会自动保留它。

如果需要一次获取所有评论，可以用一个[集合组查询](https://firebase.google.com/docs/firestore/query-data/queries#collection-group-query)读取所有名为 `comments` 的集合：

```js
import { collectionGroup } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

const db = useFirestore()
const allComments = useCollection(collectionGroup(db, 'comments'), {
  ssrKey: 'all-comments',
})
```

查询结果不包含工单 ID。请在每条评论中存储它，或者保留[文档的 `ref`](#Document-s-ref-Firestore-only-) 并读取 `comment.ref?.parent.parent?.id`。安全规则必须用 `match /{path=**}/comments/{commentId}` 代码块允许这个查询；如果要过滤或排序，还需要集合组索引。只有路径符合 `tickets/{ticketId}/comments/{commentId}` 时，才能将父文档 ID 当作工单 ID。根集合中的评论没有父文档。

## VueFire 的扩展 %{#VueFire-additions}%

VueFire 会在数据快照上添加一些属性，让它更易于使用。

### 文档的 `id` %{#Document-s-id}%

默认情况下，VueFire 会将文档 ID 或数据库键添加为不可枚举的 `id` 属性。展开对象时，这个新增属性会被省略。如果存储的对象已有可枚举的 `id`，VueFire 会覆盖它的值，展开后仍会保留该属性。对于实时数据库中的原始值，展开 `{ $value, id }` 会保留两个字段。请明确选择要写回的字段。

<FirebaseExample>

```js
this.user.id // -KguCoSMemQZw3JD6EPh
// id 是不可枚举的
Object.keys(this.user).includes('id') // false

// 它最初来自 `key` 属性
dbRef(db, 'users/-KguCoSMemQZw3JD6EPh').key // '-KguCoSMemQZw3JD6EPh'
// 详见 https://firebase.google.com/docs/reference/js/database.datasnapshot.md#datasnapshotkey
```

```js
this.user.id // jORwjIykFn1NmkdzTkhU
// id 是不可枚举的
Object.keys(this.user).includes('id') // false

// 它最初来自 `id` 属性
doc(collection(db, 'users'), 'jORwjIykFn1NmkdzTkhU').id // 'jORwjIykFn1NmkdzTkhU'
// 详见 https://firebase.google.com/docs/reference/js/firestore_.documentreference.md#documentreferenceid
```

</FirebaseExample>

这一行为可以通过 [`serialize`/`converter` 选项](./global-options.md#Custom-serialize-converter)自定义。注意，无论哪种情况，**你都必须保留 `id` 属性，VueFire 才能正常工作**。

### 文档的 `ref`（仅限 Firestore） %{#Document-s-ref-Firestore-only-}%

要更新或删除文档，通常只需要它的 `id`：

```js
updateDoc(doc(db, 'todos', todo.id), { done: true })
```

如果代码不知道文档属于哪个集合，例如处理集合组查询的结果时，可以在转换器中添加引用：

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
    // 不可枚举，与 VueFire 默认添加的 `id` 一样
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

- 保留 `markRaw()`。否则，从绑定中读取 `todo.ref` 会抛出 `TypeError`。
- 让该属性保持不可枚举。VueFire 会把可枚举的引用当作[嵌套引用](#References-Firestore-only-)处理，写入时还会把它存进文档。`{ ...todo }` 这样的展开写法会省略 `ref`。
- 如果你的文档已经有 `ref` 字段，请换一个名称。
- `withConverter()` 只作用于该数据源的文档。没有自己的转换器的嵌套引用会使用[全局转换器](./global-options.md#Custom-serialize-converter)，因此要让它们也带有 `ref`，请设置 `globalFirestoreOptions.converter`。
- 使用 [SSR](./ssr.md) 时，服务器上有 `ref`，但它不会被序列化。水合之后，即使 `pending` 为 `false`，`todo.ref` 在客户端收到数据之前仍是 `undefined`。请在事件处理函数中检查 `todo.ref`，如果 `complete()` 返回 `false`，请提示用户重试。不要在渲染的模板中使用 `ref`。

### GeoPoint（仅限 Firestore） %{#GeoPoints-Firestore-only-}%

VueFire 会保留 Firestore 的 [GeoPoint](https://firebase.google.com/docs/reference/js/firestore_.geopoint) 实例。对于一个带有 `location` 字段的文档，可以在文档加载完成后读取 `city.value.location.latitude` 和 `city.value.location.longitude`。

### 时间戳（仅限 Firestore） %{#Timestamps-Firestore-only-}%

使用 `event.value.date.toDate()` 将 Firestore 的 [Timestamp](https://firebase.google.com/docs/reference/js/firestore_.timestamp) 转换为 JavaScript Date。请先检查文档和字段是否存在。VueFire 默认会估算尚未确定的服务器时间戳（`snapshotOptions: { serverTimestamps: 'estimate' }`）。如果你修改了 `snapshotOptions`，或者使用了忽略快照选项的转换器，它们可能为 `null`。关于两种数据库的情况，请参阅[写入时间戳](./writing-data.md#Server-timestamps)。

### 引用（仅限 Firestore） %{#References-Firestore-only-}%

在 Firestore 中，你可以存储[嵌套引用](https://firebase.google.com/docs/firestore/manage-data/structure-data)。可以把它们看作文档中指向其他文档的指针。VueFire 会自动绑定在集合和文档中找到的引用。这同样适用于嵌套引用（即在已绑定的引用中找到的引用）。默认情况下，VueFire 会在这一层（2 层嵌套）停止，但你可以通过 `maxRefDepth` 修改这一行为。

假设有一些*用户*，他们拥有的*文档*会被其他*用户*查看。**users/1** 可能是这样的：

```js
{
  name: 'Claire',
  documents: [
    // 文档存储在别处，这里只保存了一个引用
    doc(collection(db, 'documents'), 'gift-list'),
  ],
}
```

在上面的示例中，`documents` 是一个引用数组。我们来看看由 `gift-list` 标识的文档：

```js
{
  content: '...',
  sharedWith: [
    doc(collection(db, 'users'), '2'),
    doc(collection(db, 'users'), '3'),
  ]
}
```

`sharedWith` 同样是一个引用数组，不过这些引用指向的是用户。而用户又包含指向文档的引用，因此，如果我们自动绑定每一个嵌套引用，最终可能会得到一个无限消耗内存的绑定。默认情况下，如果我们用 VueFire 绑定 `users/1`，最终会得到如下结果：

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

`documents.sharedWith.documents` 最终变成了字符串数组。这些字符串实际上是*路径*，可以传给 `doc()`，例如 `doc(db, 'documents/leon-book')`，以获取该文档的实际引用。由于它是字符串而不是引用，因此可以把用 VueFire 绑定的文档以纯文本形式显示出来。

你可以通过提供 [`maxRefDepth` 选项](/api/vuefire/interfaces/UseDocumentOptions.html#maxRefDepth)来自定义这一行为：

```js
// 覆盖 maxRefDepth 的默认值 2
useDocument(doc(db, 'users/1'), { maxRefDepth: 1 })
```

在[写入数据](./writing-data.md)一节中可以了解更多关于[将引用写入数据库](./writing-data.md#References)的内容。

<!-- next -->
在 `main` 分支上（尚未发布，计划在 VueFire 3.5 中提供），可以传入 `waitForRefs: true`，等引用加载完成后再显示文档。

默认情况下，文档一到达就会显示，仍在加载的引用以路径表示。使用 `waitForRefs` 后，加载过程中不会再显示这些路径：

```js
useDocument(doc(db, 'users/1'), { waitForRefs: true })
```

- 首次加载时，在文档及其引用全部到达之前，`useDocument()` 返回的 ref 一直是 `undefined`，`pending` 也保持为 `true`。
- 当你切换到另一个文档，或某次变更新增或替换了引用时，ref 会保留之前的版本，直到新版本完整为止。同一文档发生变更时，`pending` 保持为 `false`。如果希望切换文档时立即清空 ref，请使用 `reset: true`。
- 服务端渲染之后，注水的数据会一直显示在页面上，直到浏览器中重新加载完引用。

如果首次读取或转换引用的文档失败，仍可加载包含该引用的文档，此时引用保留为路径。如果引用的文档不存在，引用会变为 `null`。如果后续读取或转换失败，引用会保留上一次的值。但如果访问被拒绝，或失败时被引用的文档正在等待其自身的引用加载，VueFire 会用路径替换该值。如果访问被拒绝，正在等待的上级文档会变为 `null`，直到新版本加载完成。如果 VueFire 因其他原因放弃正在进行的更新，只有当旧版本的对应路径下存在对象时，才会将正在等待的上级文档设为 `null`。

和往常一样，发生错误时会立即设置 `error`，尚未完成的 `promise` 也会立即被拒绝。此时即使其他引用仍在加载，`pending` 也会变为 `false`。

如果新版本移除或替换了某个引用，VueFire 会立即停止监听旧引用。即使之后访问权限被撤销，旧引用的数据仍可能显示在页面上，直到新版本加载完成。

超过 `maxRefDepth` 深度的引用仍保留为路径。该选项适用于 `useDocument()` 以及绑定文档的 `$firestoreBind()`。它不会改变集合的行为，集合的首次加载由 `wait` 控制。要对所有文档启用，请设置 `globalFirestoreOptions.waitForRefs = true`。
<!-- end -->

### 原始值（仅限 Database） %{#Primitive-values-Database-only-}%

在 Realtime Database 中，你可以 *push* 字符串、数字、布尔值等原始值。当你对包含原始值的数据库 ref 调用 `useDatabaseList()` 时，**得到的值会略有不同**。你得到的不是一个值数组，而是一个**带有 `$value` 和 `id` 属性**的对象数组。这是因为 VueFire 需要记录每个值的键名，才能添加、更新或删除它们。

```js
import { ref as databaseRef, push } from 'firebase/database'

const numbersRef = databaseRef(db, 'numbers')
// 添加一些数字
push(numbersRef, 24)
push(numbersRef, 7)
push(numbersRef, 10)

const numberList = useDatabaseList(numbersRef)
// [{ $value: 24, id: '...' }, { $value: 7, id: '...' }, { $value: 10, id: '...' }]
// 注意顺序可能不同
```

## TypeScript %{#TypeScript}%

要强制指定类型，只需在使用各个组合式函数时传入一个泛型类型：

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

类型注解只在编译时起作用。读取 Firestore 文档时，请使用 `withConverter()` 检查字段。

### Firestore `.withConverter()` %{#Firestore-withConverter-}%

<!-- stable -->

在 VueFire 3.4（稳定版）中，实时集合的转换器抛出的异常可能会中断初始快照，使绑定一直处于 `pending` 状态。

<!-- end -->

<!-- next -->

避免在实时集合的转换器中抛出异常。在 `main` 分支上（尚未发布，计划在 VueFire 3.5 中提供），异常会设置 `error` 并停止绑定，因此只要有一个无效文档，整个集合就会停止更新。

<!-- end -->

下面的示例会在文本缺失或无效时显示 `Untitled todo`，并且只把布尔值 `true` 视为已完成。这些默认值只作用于显示的数据，不会修改存储的文档。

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
    // 与 VueFire 的默认行为一样，保持文档 ID 不可枚举。
    return Object.defineProperty(todo, 'id', { enumerable: false, writable: false })
  },
}

const source = collection(useFirestore(), 'todos').withConverter(converter)
const todos = useCollection(source)
```

为 [SSR](./ssr.md) 返回普通的、可序列化的数据。从 VueFire 3.3 开始，嵌套的类实例会保留它们的方法，但 VueFire 不会跟随其中的文档引用。Realtime Database 则使用[序列化器](./global-options.md)。
