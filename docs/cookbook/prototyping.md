---
description: Run Firestore and Realtime Database emulators with a demo project and connect a Vue 3 app using Vite.
---

# Use Firebase emulators with Vue

Run Firestore and Realtime Database locally with a demo project. This recipe uses Vue 3 and Vite. For Nuxt, follow [automatic emulator discovery](/nuxt/emulators.md).

## Start a local project

Install the [Firebase CLI and emulator prerequisites](https://firebase.google.com/docs/emulator-suite/install_and_configure). In a test directory, run `firebase init emulators` and select Firestore, Realtime Database and the Emulator UI. Configure test rules that let your test user access the paths you exercise. Use the same demo project ID in your CLI and your Vue app.

```sh
firebase emulators:start --project demo-vuefire --only firestore,database
```

## Connect the SDK

Use this file in place of `src/firebase.js` from [Getting Started](/guide/getting-started.md#Setup). It targets only the demo project. Match the ports to the ones printed by the CLI. Connect each emulator once before the first database operation.

```js
import { initializeApp } from 'firebase/app'
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore'
import { connectDatabaseEmulator, getDatabase } from 'firebase/database'

export const firebaseApp = initializeApp({
  projectId: 'demo-vuefire',
  databaseURL: 'https://demo-vuefire-default-rtdb.firebaseio.com',
})

connectFirestoreEmulator(getFirestore(firebaseApp), '127.0.0.1', 8080)
connectDatabaseEmulator(getDatabase(firebaseApp), '127.0.0.1', 9000)
```

Keep emulator connections in a development-only entry point when you integrate this recipe into an existing app. Never deploy local test rules with your production project.

## Check the connection

Start Vue in a second terminal with `npm run dev`. Open the [write example](/guide/writing-data.md) in two tabs. Add a todo in one tab and watch it appear in the other. Confirm in the Emulator UI that the record is in the expected database. If the browser runs on another device, its loopback address points to that device.
