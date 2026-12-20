---
description: Elige una configuración con Vue o Nuxt y descubre cómo VueFire mantiene reactivos los datos de Firebase, los usuarios autenticados y las subidas de archivos.
---

# Introducción %{#Introduction}%

VueFire conecta Firebase con el sistema de reactividad de Vue. Empieza con la [guía de Vue](./getting-started.md) o la [guía de Nuxt](/es/nuxt/getting-started.md) para mostrar una lista de tareas en tu app.

¿Vas a actualizar una app existente? Consulta los [cambios de VueFire 3.4](./upgrading.md) o la [lista de comprobación de Nuxt VueFire 1.3](/es/nuxt/upgrading.md).

## Por qué VueFire %{#Why-VueFire}%

El SDK de Firebase para JS te permite suscribirte a los cambios en Cloud Firestore o Realtime Database. En un componente de Vue, tienes que guardar los resultados en un ref y detener el listener cuando el componente se desmonta.

Aquí tienes una lista sencilla con el SDK modular de Firebase. Ambos ejemplos suponen que ya has [inicializado Firebase](./getting-started.md#Setup) en `firebase.js`. Cambia de base de datos con los botones que hay encima de cada ejemplo.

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

Con VueFire registrado, pasa la misma fuente a un composable. VueFire crea el ref, mantiene la lista sincronizada y cancela la suscripción cuando el componente se desmonta.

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

Usa `todos` directamente en tu plantilla. Los ejemplos anteriores se suscriben a una referencia fija de la base de datos. Reasignar una variable que contiene esa referencia no cambia la suscripción.

Para cambiar de suscripción cuando cambia la fuente, pasa al composable un getter, un ref computado o un `shallowRef`. VueFire también puede seguir [referencias anidadas de Firestore](./realtime-data.md#References-Firestore-only-).

[Crea tu primera lista con Vue](./getting-started.md) o [configura VueFire para Nuxt](/es/nuxt/getting-started.md).
