---
description: Choisissez une configuration Vue ou Nuxt et découvrez comment VueFire rend réactifs les données Firebase, l’utilisateur connecté et les téléversements de fichiers.
---

# Introduction %{#Introduction}%

VueFire relie Firebase au système de réactivité de Vue. Commencez par le [guide Vue](./getting-started.md) ou le [guide Nuxt](/fr/nuxt/getting-started.md) pour afficher une liste de tâches dans votre application.

Vous mettez à jour une application existante ? Consultez les [changements de VueFire 3.4](./upgrading.md) ou la [liste de contrôle pour Nuxt VueFire 1.3](/fr/nuxt/upgrading.md).

## Pourquoi VueFire %{#Why-VueFire}%

Le SDK JS de Firebase vous permet de vous abonner aux changements dans Cloud Firestore ou Realtime Database. Dans un composant Vue, vous devez stocker les résultats dans une ref et arrêter l’écouteur lorsque le composant est démonté.

Voici une liste simple qui utilise le SDK Firebase modulaire. Les deux exemples supposent que vous avez [initialisé Firebase](./getting-started.md#Setup) dans `firebase.js`. Passez d’une base de données à l’autre avec les boutons au-dessus de chaque exemple.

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

Une fois VueFire enregistré, passez la même source à un composable. VueFire crée la ref, garde la liste synchronisée et se désabonne lorsque le composant est démonté.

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

Utilisez `todos` directement dans votre template. Les exemples ci-dessus s’abonnent à une référence de base de données fixe. Réaffecter une variable qui contient cette référence ne change pas d’abonnement.

Pour changer d’abonnement lorsque la source change, passez au composable un getter, une ref calculée ou une `shallowRef`. VueFire peut aussi suivre les [références Firestore imbriquées](./realtime-data.md#References-Firestore-only-).

[Créez votre première liste avec Vue](./getting-started.md) ou [configurez Nuxt VueFire](/fr/nuxt/getting-started.md).
