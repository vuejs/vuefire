---
description: 在 Vue 组件中使用选项式 API 声明 Firebase 绑定，或者在方法中绑定和解绑数据源。
---

# 选项式 API 实时数据 %{#Options-API-Realtime-Data}%

使用选项式 API 时，可以在 `firebase` 或 `firestore` 中声明一个固定的数据源；当数据源会变化时，也可以在方法中进行绑定。这两种方式都会让组件的数据保持同步，直到组件卸载。写入变更请使用 [Firebase SDK](./writing-data.md)。

## 配置 %{#Setup}%

<!-- stable -->
使用 VueFire 3.3.0 时，下方的选项式 API 示例需要 Vue 3.3 或更高版本。在 Vue 2.7 或 Vue 3.2 中，请使用[组合式 API](./getting-started.md#Composition-API) 绑定数据。
<!-- end -->

<!-- next -->
**VueFire 3.4（尚未发布）**

下方的选项式 API 配置示例使用 Vue 3。如果使用 [Vue 2.7](./getting-started.md#Vue-2)，请从 `vue-demi` 导入 `createApp`，并将数据库模块传给 `VueFire(app, options)`。
<!-- end -->

为你使用的每种数据库，向 [Vue 插件](./getting-started.md#Setup)添加对应的模块。下面这个 Vue 3 示例同时启用了两者。

```js
import { createApp } from 'vue'
import { VueFire, VueFireDatabaseOptionsAPI, VueFireFirestoreOptionsAPI } from 'vuefire'
import { firebaseApp } from './firebase'
import App from './App.vue'

const app = createApp(App)
app.use(VueFire, {
  firebaseApp,
  modules: [VueFireDatabaseOptionsAPI(), VueFireFirestoreOptionsAPI()],
})
app.mount('#app')
```

传给这些模块的选项会作用于选项式 API 的绑定。关于与组合式 API 共享的默认值，请参阅[全局选项](./global-options.md)。

## 声明式绑定 %{#Declarative-binding}%

在 `data()` 中声明一个对应的属性。列表初始化为空数组，单条记录则初始化为 `null`。

<FirebaseExample>

```vue
<script>
import { getDatabase, ref as dbRef } from 'firebase/database'
import { firebaseApp } from './firebase'

export default {
  data: () => ({ todos: [] }),
  firebase: {
    todos: dbRef(getDatabase(firebaseApp), 'todos'),
  },
}
</script>

<template>
  <p>{{ todos.length }} todos</p>
</template>
```

```vue
<script>
import { collection, getFirestore } from 'firebase/firestore'
import { firebaseApp } from './firebase'

export default {
  data: () => ({ todos: [] }),
  firestore: {
    todos: collection(getFirestore(firebaseApp), 'todos'),
  },
}
</script>

<template>
  <p>{{ todos.length }} todos</p>
</template>
```

</FirebaseExample>

## 编程式绑定 %{#Programmatic-binding}%

如果 ID 会变化，请侦听对应的 prop，并绑定到新的数据源。绑定方法会返回一个代表初始读取的 promise。重新绑定同一个属性时，旧的订阅会被移除。

<FirebaseExample>

```js
import { getDatabase, ref as dbRef } from 'firebase/database'
import { firebaseApp } from './firebase'

export default {
  props: { id: { type: String, required: true } },
  data: () => ({ todo: null }),
  watch: {
    id: {
      immediate: true,
      handler(id) {
        const source = dbRef(getDatabase(firebaseApp), 'todos/' + id)
        return this.$databaseBind('todo', source)
      },
    },
  },
}
```

```js
import { doc, getFirestore } from 'firebase/firestore'
import { firebaseApp } from './firebase'

export default {
  props: { id: { type: String, required: true } },
  data: () => ({ todo: null }),
  watch: {
    id: {
      immediate: true,
      handler(id) {
        const source = doc(getFirestore(firebaseApp), 'todos', id)
        return this.$firestoreBind('todo', source)
      },
    },
  },
}
```

</FirebaseExample>

## 解绑/取消订阅变更 %{#Unbinding-Unsubscribing-to-changes}%

虽然 VueFire 会在需要时自动解绑组件中绑定的所有引用，但你可能仍然希望自己手动解绑，例如为了不再显示某个文档或集合的更新，或者因为用户已退出登录、不再拥有相应的权限。

<FirebaseExample>

```js
// 取消订阅数据库的更新
this.$databaseUnbind('user')
this.$databaseUnbind('documents')
```

```js
// 取消订阅 Firestore 的更新
this.$firestoreUnbind('user')
this.$firestoreUnbind('documents')
```

</FirebaseExample>

以下调用是不同的可选方案。第一次调用就会解除绑定，因此尝试其他调用前，请重新绑定该属性。

默认情况下，VueFire **不会重置**已绑定的属性，但你可以通过向 `$databaseUnbind()` 或 `$firestoreUnbind()` 传入第二个参数来自定义这一行为：

<FirebaseExample>

```js
// 默认行为：解绑后保持属性不变
this.$databaseUnbind('user')
// 等同于
this.$databaseUnbind('user', false)
// 之后 this.user 会保留它的值，例如 { name: 'Eduardo' }

// 如果把第二个参数设为 `true`，属性会被重置为一个标准值
// 对于绑定为原始值或对象的引用，这个标准值是 `null`
this.$databaseUnbind('user', true)
// 之后，this.user === null。

// 对于绑定为数组的引用，这个标准值是一个空数组
this.$databaseUnbind('documents', true)
// this.documents === []

// 你可以用一个函数代替 `true`，指定属性要重置成什么值
this.$databaseUnbind('user', () => ({ name: 'unregistered' }))
// this.user === { name: 'unregistered' }

```

```js
// 默认情况下，属性会保留当前的值。
this.$firestoreUnbind('user')
this.$firestoreUnbind('user', false)
// this.user === { name: 'Eduardo' }

// 传入 true 可以把文档重置为 null。
this.$firestoreUnbind('user', true)
// this.user === null

// 使用函数语法自定义该值
this.$firestoreUnbind('user', () => ({ name: 'unregistered' }))
// this.user === { name: 'unregistered' }

// 传入 true 可以把集合重置为空数组。
this.$firestoreUnbind('documents', true)
// this.documents === []
```

</FirebaseExample>

你也可以在*绑定*时通过 `reset` 选项自定义这一行为：

<FirebaseExample>

```js
// 为 reset 使用布尔值
await this.$databaseBind('user', userRef)
this.$databaseBind('user', otherUserRef, { reset: true })
// 在首次获取到用户之前，你会得到
// this.user === null
```

```js
// 为 reset 使用布尔值
await this.$firestoreBind('user', userRef)
this.$firestoreBind('user', otherUserRef, { reset: true })
// 在首次获取到用户之前，你会得到
// this.user === null
```

</FirebaseExample>

你还可以在添加选项式 API 模块时，全局修改这一行为：

<FirebaseExample>

```ts
VueFireDatabaseOptionsAPI({
  reset: true,
})
```

```ts
VueFireFirestoreOptionsAPI({
  reset: true,
})
```

</FirebaseExample>
