---
description: Définissez les options de liaison par défaut de Firestore et Realtime Database pour la Composition API et l’Options API de Vue.
---

# Options globales de Firestore et Database %{#Firestore-and-Database-global-Options}%

Définissez les valeurs par défaut avant de créer des liaisons. Elles s’appliquent à la Composition API comme à l’Options API. Modifiez plutôt les options d’une liaison individuelle lorsqu’un seul composant a besoin d’un comportement différent. Dans les applications SSR, gardez des valeurs par défaut partagées indépendantes de l’utilisateur courant.

## `serialize`/`converter` personnalisé %{#Custom-serialize-converter}%

Par défaut, VueFire ajoute l’identifiant du document ou la clé de la base sous forme de propriété `id` non énumérable. La décomposition par spread omet cette nouvelle propriété. Si l’objet stocké possède déjà un `id` énumérable, VueFire en remplace la valeur et le spread le conserve. Pour les valeurs primitives de Realtime Database, le spread conserve les deux champs de `{ $value, id }`. Choisissez explicitement les champs à réécrire.

Les exemples ci-dessous ajoutent un libellé d’affichage directement à l’objet renvoyé afin de conserver son `id`.

<FirebaseExample>

```js
import { databaseDefaultSerializer, globalDatabaseOptions } from 'vuefire'

globalDatabaseOptions.serialize = (snapshot) => {
  const data = databaseDefaultSerializer(snapshot)
  if (data) data.label = data.text ?? snapshot.key
  return data
}
```

```js
import { firestoreDefaultConverter, globalFirestoreOptions } from 'vuefire'

globalFirestoreOptions.converter = {
  toFirestore: firestoreDefaultConverter.toFirestore,
  fromFirestore(snapshot, options) {
    const data = firestoreDefaultConverter.fromFirestore(snapshot, options)
    if (data) data.label = data.text ?? snapshot.id
    return data
  },
}
```

</FirebaseExample>

Ce libellé supplémentaire sert uniquement à l’affichage. Lorsque vous [écrivez des modifications](./writing-data.md), n’envoyez que les champs que vous voulez stocker.

Pour accéder aux métadonnées du snapshot côté client, ajoutez un champ non énumérable dans le convertisseur Firestore. La syntaxe de décomposition ignore ce champ et le convertisseur par défaut reste inchangé.

Si vos documents utilisent déjà `$meta`, choisissez un autre nom pour les métadonnées. Cet exemple conserve le champ existant.

```js
import { collection } from 'firebase/firestore'
import { firestoreDefaultConverter, useCollection, useFirestore } from 'vuefire'

const converter = {
  toFirestore: firestoreDefaultConverter.toFirestore,
  fromFirestore(snapshot, options) {
    const data = firestoreDefaultConverter.fromFirestore(snapshot, options)
    if (data && !Object.prototype.hasOwnProperty.call(data, '$meta')) {
      Object.defineProperty(data, '$meta', {
        value: snapshot.metadata,
        configurable: true,
        enumerable: false,
      })
    }
    return data
  },
}

const source = collection(useFirestore(), 'todos').withConverter(converter)
const todos = useCollection(source)
```

L’écouteur de la collection ignore les modifications qui touchent uniquement les métadonnées. Même après la confirmation d’une écriture locale par le serveur, `$meta.hasPendingWrites` peut rester à `true` jusqu’à la prochaine modification des données du document.
