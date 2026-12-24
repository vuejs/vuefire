<script setup>
import {useDemo} from "./demo"
const {database} = useDemo()
</script>

<div class="home-examples vp-doc">

<FirebaseExample id="home-examples" standalone v-model:database="database">

```vue
<script setup>
import { ref as dbRef } from 'firebase/database'
import { useDatabase, useDatabaseList } from 'vuefire'

const db = useDatabase()
const todos = useDatabaseList(dbRef(db, 'todos'))
</script>

<template>
  <p v-for="todo in todos" :key="todo.id">{{ todo.text }}</p>
</template>
```

```vue
<script setup>
import { collection } from 'firebase/firestore'
import { useCollection, useFirestore } from 'vuefire'

const db = useFirestore()
const todos = useCollection(collection(db, 'todos'))
</script>

<template>
  <p v-for="todo in todos" :key="todo.id">{{ todo.text }}</p>
</template>
```

</FirebaseExample>

</div>
