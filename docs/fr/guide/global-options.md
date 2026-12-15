---
description: Définissez les options de liaison par défaut de Firestore et Realtime Database pour la Composition API et l’Options API de Vue.
---

# Options globales de Firestore et Database %{#Firestore-and-Database-global-Options}%

Définissez les valeurs par défaut avant de créer des liaisons. Elles s’appliquent à la Composition API comme à l’Options API. Modifiez plutôt les options d’une liaison individuelle lorsqu’un seul composant a besoin d’un comportement différent. Dans les applications SSR, gardez des valeurs par défaut partagées indépendantes de l’utilisateur courant.

## `serialize`/`converter` personnalisé %{#Custom-serialize-converter}%

Conservez l’`id` d’origine pour que VueFire puisse identifier les enregistrements. Par défaut, les documents Firestore et les objets Realtime Database ont un `id` non énumérable, si bien que la décomposition de l’objet le supprime. Pour les valeurs primitives de Realtime Database, le serializer renvoie `{ $value, id }` et une décomposition conserve les deux propriétés.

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
