---
description: 使用模块化的 Firebase SDK 添加、更新和删除数据，并在 VueFire 绑定中看到这些变化。
---

# 写入 Firebase 数据 %{#Write-Firebase-data}%

VueFire 会让一个只读 ref 与 Firebase 保持同步。修改数据请通过 Firebase SDK 进行。活跃的监听器会更新列表，包括来自其他客户端的变更。

## 添加、更新和删除待办事项 %{#Add-update-and-delete-todos}%

[注册 VueFire](./getting-started.md#Setup) 之后，请按照[对应数据库的配置说明](./getting-started.md#Collections-Lists)操作。对于 Realtime Database，请在 `src/firebase.js` 中加入它的 `databaseURL`。

使用示例上方的按钮选择你的数据库，并在 `src/App.vue` 中使用该组件。请使用模拟器或测试项目，并确保应用可以读写 `todos`。删除按钮会从所选数据库中删除一条真实记录。

<FirebaseExample>

```vue
<script setup>
import { ref } from 'vue'
import { child, push, ref as dbRef, remove, update } from 'firebase/database'
import { useDatabase, useDatabaseList } from 'vuefire'

const source = dbRef(useDatabase(), 'todos')
const { data: todos, pending, error } = useDatabaseList(source)

const add = (text) => push(source, { text, done: false })
const toggle = (todo) => update(child(source, todo.id), { done: !todo.done })
const discard = (todo) => remove(child(source, todo.id))

const text = ref('')
const saving = ref(false)
const message = ref('')

async function save(action) {
  if (saving.value) return
  saving.value = true
  message.value = ''
  try {
    await action()
  } catch {
    message.value = 'Could not save. Check your connection and write permissions.'
  } finally {
    saving.value = false
  }
}

async function submit() {
  const value = text.value.trim()
  if (!value) return
  await save(async () => {
    await add(value)
    text.value = ''
  })
}
</script>

<template>
  <form @submit.prevent="submit">
    <label>New todo <input v-model="text" :disabled="saving" /></label>
    <button :disabled="saving || !text.trim()">Add</button>
  </form>
  <p v-if="message" role="alert">{{ message }}</p>
  <p v-if="error">Could not read the list. Check your read permissions.</p>
  <p v-else-if="pending">Loading…</p>
  <p v-else-if="!todos.length">No todos yet.</p>
  <ul v-else>
    <li v-for="todo in todos" :key="todo.id">
      {{ todo.text }}
      <button :disabled="saving" @click="save(() => toggle(todo))">
        {{ todo.done ? 'Reopen' : 'Complete' }}
      </button>
      <button :disabled="saving" @click="save(() => discard(todo))">Delete</button>
    </li>
  </ul>
</template>
```

```vue
<script setup>
import { ref } from 'vue'
import { addDoc, collection, deleteDoc, doc, updateDoc } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

const source = collection(useFirestore(), 'todos')
const { data: todos, pending, error } = useCollection(source)

const add = (text) => addDoc(source, { text, done: false })
const toggle = (todo) => updateDoc(doc(source, todo.id), { done: !todo.done })
const discard = (todo) => deleteDoc(doc(source, todo.id))

const text = ref('')
const saving = ref(false)
const message = ref('')

async function save(action) {
  if (saving.value) return
  saving.value = true
  message.value = ''
  try {
    await action()
  } catch {
    message.value = 'Could not save. Check your connection and write permissions.'
  } finally {
    saving.value = false
  }
}

async function submit() {
  const value = text.value.trim()
  if (!value) return
  await save(async () => {
    await add(value)
    text.value = ''
  })
}
</script>

<template>
  <form @submit.prevent="submit">
    <label>New todo <input v-model="text" :disabled="saving" /></label>
    <button :disabled="saving || !text.trim()">Add</button>
  </form>
  <p v-if="message" role="alert">{{ message }}</p>
  <p v-if="error">Could not read the list. Check your read permissions.</p>
  <p v-else-if="pending">Loading…</p>
  <p v-else-if="!todos.length">No todos yet.</p>
  <ul v-else>
    <li v-for="todo in todos" :key="todo.id">
      {{ todo.text }}
      <button :disabled="saving" @click="save(() => toggle(todo))">
        {{ todo.done ? 'Reopen' : 'Complete' }}
      </button>
      <button :disabled="saving" @click="save(() => discard(todo))">Delete</button>
    </li>
  </ul>
</template>
```

</FirebaseExample>

添加 **Buy milk**，将它标记为已完成，然后打开第二个标签页。两个标签页都应该显示 **Reopen**。删除这条测试数据，并确认它从两个列表中都消失了。

## 选择写入操作 %{#Choose-a-write-operation}%

| 目的 | Realtime Database | Firestore |
| --- | --- | --- |
| 创建一条带有自动生成键名的记录 | `push` | `addDoc` |
| 替换已知路径上的数据 | `set` | `setDoc` |
| 修改特定字段 | `update` | `updateDoc` |
| 删除一条记录 | `remove` | `deleteDoc` |

使用 VueFire 提供的键名或文档 ID 来定位记录。只修改了一个字段时，不要把整个绑定对象发送回去。Firestore 的 `updateDoc` 要求文档已经存在，而 Realtime Database 的 update 可以创建不存在的路径。

## 处理写入失败 %{#Handle-failed-writes}%

绑定的 `error` 描述的是读取失败。写入失败需要单独捕获。本地变更可能会在服务器接受写入之前就出现在 UI 中。请等待写入的 promise 完成后，再清空表单或显示确认信息。

对于依赖前一个值的并发编辑，请使用 [Firestore 事务](https://firebase.google.com/docs/firestore/manage-data/transactions)或 [Realtime Database 事务](https://firebase.google.com/docs/database/web/read-and-write#save_data_as_transactions)。如果只想显示列表的一部分，请[筛选数据源](./querying.md)。

## 引用 %{#References}%

对于 Firestore 的引用字段，请写入一个 `DocumentReference`。读取时，VueFire 可以[跟随该引用](./realtime-data.md#References-Firestore-only-)。对于 Realtime Database，请存储关联记录的键名，并单独绑定到它的路径。

```js
import { doc, updateDoc } from 'firebase/firestore'
import { useFirestore } from 'vuefire'

const db = useFirestore()
function assignTodo(todoId, userId) {
  return updateDoc(doc(db, 'todos', todoId), {
    owner: doc(db, 'users', userId),
  })
}
```

## 位置与日期 %{#Locations-and-dates}%

请使用 Firestore 的 `GeoPoint` 和 `Timestamp` 类型来表示地理坐标和日期。下面的示例会更新一个已有的文档。

```js
import { doc, GeoPoint, Timestamp, updateDoc } from 'firebase/firestore'
import { useFirestore } from 'vuefire'

const event = doc(useFirestore(), 'events', 'first')
function scheduleEvent(date) {
  return updateDoc(event, {
    location: new GeoPoint(48.8588, 2.277),
    date: Timestamp.fromDate(date),
  })
}
```

## 服务器时间戳 %{#Server-timestamps}%

使用 `serverTimestamp()` 记录 Firebase 处理写入的时间。Realtime Database 存储的是自 Unix 纪元以来的毫秒数，Firestore 存储的则是一个 Timestamp。

<FirebaseExample>

```js
import { push, ref as dbRef, serverTimestamp } from 'firebase/database'
import { useDatabase } from 'vuefire'

const todos = dbRef(useDatabase(), 'todos')
function addTodo(text) {
  return push(todos, { text, done: false, createdAt: serverTimestamp() })
}
```

```js
import { addDoc, collection, serverTimestamp } from 'firebase/firestore'
import { useFirestore } from 'vuefire'

const todos = collection(useFirestore(), 'todos')
function addTodo(text) {
  return addDoc(todos, { text, done: false, createdAt: serverTimestamp() })
}
```

</FirebaseExample>
