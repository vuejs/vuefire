---
description: 使用 VueFire 中的 pending 和 error ref，区分初始加载、空的 Firebase 结果和读取失败。
---

# 加载、空数据与错误状态 %{#Loading-empty-and-error-states}%

集合一开始是一个空数组。在决定是否显示空状态之前，请先检查 `pending` 和 `error`。本示例假设你已经[注册了 VueFire](/zh/guide/getting-started.md#Setup)，并创建了一个名为 `todos` 的 Firestore 集合。

```vue
<script setup>
import { collection } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

const { data: todos, pending, error } = useCollection(
  collection(useFirestore(), 'todos')
)
</script>

<template>
  <section aria-label="Todos" :aria-busy="pending">
    <p v-if="error" role="alert">Could not load todos. Check your access.</p>
    <p v-else-if="pending" role="status">Loading todos…</p>
    <p v-else-if="!todos.length">No todos yet. Add your first one.</p>
    <ul v-else>
      <li v-for="todo in todos" :key="todo.id">{{ todo.text }}</li>
    </ul>
  </section>
</template>
```

请先[设置实时数据库](../guide/getting-started.md#Collections-Lists)，在 Firebase 配置中添加 `databaseURL`，并在该数据库中将 `todos/first/text` 设为 `Buy milk`。 对于 Realtime Database，请将脚本替换为下面的代码，模板保持不变。

```vue
<script setup>
import { ref as dbRef } from 'firebase/database'
import { useDatabase, useDatabaseList } from 'vuefire'

const { data: todos, pending, error } = useDatabaseList(
  dbRef(useDatabase(), 'todos')
)
</script>
```

## 测试各种状态 %{#Test-the-states}%

1. 在 `todos` 数据源为空且可读的情况下打开应用。初始读取完成后，应该会看到空状态提示。
2. [添加一个待办事项](/zh/guide/writing-data.md)。列表应该会取代空状态提示。
3. 在[本地模拟器](./prototyping.md)中拒绝读取并重新加载页面，应该会看到访问受限的提示。恢复规则并重新加载，以测试恢复情况。

在权限被拒绝时，VueFire 3.3 及更高版本会清除数据。这就是为什么要先检查错误、再检查是否为空。写入失败与订阅失败是两回事，请在表单的提交处理函数中捕获它。
