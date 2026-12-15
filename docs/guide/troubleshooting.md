---
description: Diagnose empty results, denied reads, sign-in issues and hydration problems in VueFire using a small local example.
---

# Troubleshoot VueFire

Start with a small component and a known record. Reproduce the problem with the [local emulators](/cookbook/prototyping.md) or a test project before changing rules or credentials.

## A list is empty

1. Check `pending` and `error` first. An empty array can mean the first read is still running or access was denied. See [loading states](/cookbook/loading-state.md).
2. Verify the project ID and database. A Firestore collection called `todos` and a Realtime Database path called `todos` are different sources.
3. Compare the query with a record you have permission to read. A boolean filter for `false` excludes the string `"false"` and missing fields. Check any required indexes in the Firebase error.

## A write disappears

Changing a Vue ref does not save data to Firebase. Use an [SDK write](./writing-data.md) and await its promise. A rejected write can briefly appear in a local listener before Firebase rolls it back. Handle the write error separately from the read error.

## Navigation shows the previous document

Creating a document reference once captures the current route parameter. Pass a computed ref or a getter to the binding so it can resubscribe. Return `null` until the ID is available. See [switching subscriptions](./realtime-data.md#Switch-subscriptions).

## Authentication is missing on reload

Install `VueFireAuth()` before the first navigation. Wait for `getCurrentUser()` before deciding to redirect. A server cannot read the browser's local Auth state. For Nuxt, check [session cookies](/nuxt/auth.md#Session-Cookie).

## Server HTML differs from the browser

Check that each request owns a Vue app, that the client restores state before mounting and that queries use [distinct SSR keys](./ssr.md#Manual-SSR-keys). Do not keep private data in a shared module-level ref.

## A file does not download

Verify `storageBucket`, the object path including capitalization and the user's read permissions. If you replaced the object outside the app, call `refresh()` on the [URL binding](./storage.md#Downloading-Files).

## Report a reproducible problem

Include the versions of Vue, VueFire, Firebase and Nuxt if applicable, the smallest component that demonstrates the problem, the rendering mode and the expected result. Remove private data, tokens and service account credentials before [opening an issue](https://github.com/vuejs/vuefire/issues).
