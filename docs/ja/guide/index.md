---
description: Vue と Nuxt のどちらで使うかを選び、VueFire が Firebase のデータ、サインイン中のユーザー、ファイルのアップロードをリアクティブに保つ仕組みを学びます。
---

# はじめに %{#Introduction}%

VueFire は Firebase を Vue のリアクティビティシステムにつなぎます。アプリで todo のリストを表示するには、[Vue ガイド](./getting-started.md)または [Nuxt ガイド](/ja/nuxt/getting-started.md)から始めてください。

既存のアプリをアップグレードする場合は、[VueFire 3.4 の変更点](./upgrading.md)または [Nuxt VueFire 1.3 のチェックリスト](/ja/nuxt/upgrading.md)を確認してください。

## VueFire を選ぶ理由 %{#Why-VueFire}%

Firebase JS SDK を使うと、Cloud Firestore や Realtime Database の変更を購読できます。Vue コンポーネントでは、その結果を ref に格納し、コンポーネントのアンマウント時にリスナーを停止する必要があります。

次の例は、モジュール形式の Firebase SDK を使ったシンプルなリストです。どちらの例も、`firebase.js` で [Firebase を初期化済み](./getting-started.md#Setup)であることを前提としています。各例の上にあるボタンでデータベースを切り替えられます。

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

VueFire を登録したら、同じソースをコンポーザブルに渡します。VueFire が ref を作成してリストを同期し続け、コンポーネントのアンマウント時に購読を解除します。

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

`todos` はそのままテンプレートで使えます。上の例は固定のデータベース参照を購読しています。その参照を保持している変数に別の値を代入しても、購読は切り替わりません。

ソースの変化に合わせて購読を切り替えるには、ゲッター、computed ref、または `shallowRef` をコンポーザブルに渡します。VueFire は[ネストされた Firestore の参照](./realtime-data.md#References-Firestore-only-)をたどることもできます。

[Vue で最初のリストを作る](./getting-started.md)か、[Nuxt VueFire をセットアップ](/ja/nuxt/getting-started.md)してください。
