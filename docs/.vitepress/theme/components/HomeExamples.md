<div class="home-examples vp-doc">

<FirebaseExample id="home-examples" standalone>

```vue
<script setup>
import { ref as dbRef } from 'firebase/database'
import { useDatabase, useDatabaseList } from 'vuefire'

const db = useDatabase()
const todos = useDatabaseList(dbRef(db, 'todos'))
</script>

<template>
  <p>{{ todos.length }} todos</p>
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
  <p>{{ todos.length }} todos</p>
</template>
```

</FirebaseExample>

</div>
