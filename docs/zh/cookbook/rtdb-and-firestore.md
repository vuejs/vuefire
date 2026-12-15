---
description: 在同一个 Vue 应用中，用 Firestore 存储共享的待办事项列表，用 Realtime Database 存储状态消息。
---

# 在 Vue 中同时使用两种 Firebase 数据库 %{#Use-both-Firebase-databases-in-Vue}%

一个应用可以用 Firestore 存储共享的待办事项列表，同时用 Realtime Database 存储一条独立的状态消息。两个 SDK 使用同一个 Firebase 应用，但它们的数据和安全规则彼此独立。

## 准备数据 %{#Prepare-the-data}%

[注册 VueFire](/zh/guide/getting-started.md#Setup) 并在 Web 配置中设置 `databaseURL`，或者[连接两个模拟器](./prototyping.md)。为应用授予这两个数据源的读取权限。

| 数据库 | 路径 | 示例数据 |
| --- | --- | --- |
| Firestore | `todos/first` | 一个 `text` 为 `Buy milk` 的文档 |
| Realtime Database | `status` | 一个 `message` 为 `Shopping today` 的对象 |

## 显示两个数据源 %{#Display-both-sources}%

```vue
<script setup>
import { ref as dbRef } from 'firebase/database'
import { collection } from 'firebase/firestore'
import {
  useCollection,
  useDatabase,
  useDatabaseObject,
  useFirestore,
} from 'vuefire'

const status = useDatabaseObject(dbRef(useDatabase(), 'status'))
const todos = useCollection(collection(useFirestore(), 'todos'))
</script>

<template>
  <p v-if="status">{{ status.message }}</p>
  <ul>
    <li v-for="todo in todos" :key="todo.id">{{ todo.text }}</li>
  </ul>
</template>
```

修改 `status/message`，确认消息会更新，而列表保持不变。然后在 Firestore 中编辑一个待办事项。请分别处理[加载和错误状态](./loading-state.md)，以免状态消息读取失败时把可以正常读取的待办事项也隐藏起来。

写入一个数据库不会更新另一个数据库。如果你需要单次原子写入，请把必须一起变更的记录放在同一个数据库中。
