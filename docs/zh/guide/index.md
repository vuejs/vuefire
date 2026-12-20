---
description: 选择 Vue 或 Nuxt 的配置方式，了解 VueFire 如何让 Firebase 数据、已登录用户和文件上传保持响应式。
---

# 简介 %{#Introduction}%

VueFire 将 Firebase 与 Vue 的响应式系统连接起来。你可以从 [Vue 指南](./getting-started.md)或 [Nuxt 指南](/zh/nuxt/getting-started.md)开始，在应用中显示一个待办事项列表。

正在升级现有应用？请查看 [VueFire 3.4 的变更](./upgrading.md)或 [Nuxt VueFire 1.3 检查清单](/zh/nuxt/upgrading.md)。

## 为什么选择 VueFire %{#Why-VueFire}%

Firebase JS SDK 允许你订阅 Cloud Firestore 或 Realtime Database 中的变更。在 Vue 组件中，你需要把结果存储在一个 ref 中，并在组件卸载时停止监听器。

下面是一个使用模块化 Firebase SDK 的简单列表。两个示例都假设你已经在 `firebase.js` 中[初始化了 Firebase](./getting-started.md#Setup)。使用每个示例上方的按钮可以在两种数据库之间切换。

<FirebaseExample id="original">

```vue
<script setup>
import { onUnmounted, ref } from 'vue'
import { getDatabase, onValue, ref as dbRef } from 'firebase/database'
import { firebaseApp } from './firebase'

const todos = ref([])
const source = dbRef(getDatabase(firebaseApp), 'todos')
const unsubscribe = onValue(source, (snapshot) => {
  const items = []
  snapshot.forEach((child) => {
    items.push({ ...child.val(), id: child.key })
  })
  todos.value = items
})

onUnmounted(unsubscribe)
</script>
```

```vue
<script setup>
import { onUnmounted, ref } from 'vue'
import { collection, getFirestore, onSnapshot } from 'firebase/firestore'
import { firebaseApp } from './firebase'

const todos = ref([])
const source = collection(getFirestore(firebaseApp), 'todos')
const unsubscribe = onSnapshot(source, (snapshot) => {
  todos.value = snapshot.docs.map((doc) => ({ ...doc.data(), id: doc.id }))
})

onUnmounted(unsubscribe)
</script>
```

</FirebaseExample>

注册 VueFire 之后，把同样的数据源传给一个组合式函数即可。VueFire 会创建 ref、保持列表同步，并在组件卸载时取消订阅。

<FirebaseExample id="getting-started">

```vue
<script setup>
import { ref as dbRef } from 'firebase/database'
import { useDatabase, useDatabaseList } from 'vuefire'

const todos = useDatabaseList(dbRef(useDatabase(), 'todos'))
</script>
```

```vue
<script setup>
import { collection } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

const todos = useCollection(collection(useFirestore(), 'todos'))
</script>
```

</FirebaseExample>

你可以直接在模板中使用 `todos`。上面的示例订阅的是一个固定的数据库引用。如果重新赋值一个保存该引用的变量，订阅并不会随之切换。

如果希望数据源变化时切换订阅，请向组合式函数传入一个 getter、一个计算属性 ref 或一个 `shallowRef`。VueFire 还可以跟随[嵌套的 Firestore 引用](./realtime-data.md#References-Firestore-only-)。

[用 Vue 构建你的第一个列表](./getting-started.md)，或者[配置 Nuxt VueFire](/zh/nuxt/getting-started.md)。
