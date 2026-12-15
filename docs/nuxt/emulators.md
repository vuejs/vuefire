---
description: Connect Nuxt VueFire to the Firebase Local Emulator Suite and test authentication, data and Security Rules locally.
---

# Local emulators

Use the Firebase Local Emulator Suite to try sign-in, edit test data and exercise Security Rules. Nuxt VueFire discovers running services during module setup. It does not start the emulators.

## Start Firebase first

1. [Install the Firebase CLI and emulator prerequisites](https://firebase.google.com/docs/emulator-suite/install_and_configure). Run `firebase init emulators` in your project and select the services you want. Configure local rules for the data you plan to read and write.
2. Use a demo project ID such as `demo-vuefire` for both the CLI and `vuefire.config.projectId`. This keeps the exercise separate from live project data. Set `databaseURL` and `storageBucket` when testing those services.
3. In one terminal, start the selected emulators. Remove unused services from the command.

```sh
firebase emulators:start --project demo-vuefire --only auth,firestore,database,storage
```

Once the CLI reports that the emulators are ready, start Nuxt in a second terminal.

```sh
npm run dev
```

Look for `Enabling firestore emulator` and similar messages in the Nuxt logs. Confirm the project and ports before writing data. In the Emulator UI, add a document under `todos` with `text` set to `Buy milk` and `done` set to `false`. The [filtered list](./realtime-data.md#Filter-a-Firestore-collection) should update.

## How discovery works

During development the module asks the Emulator Hub at `http://127.0.0.1:4400/emulators` for Auth, Firestore, Realtime Database, Functions and Storage. It connects to the services the Hub reports. You still need to [enable Auth](./auth.md) for the Auth composables.

With [session cookies](./auth.md#Session-Cookie) and no Admin credentials, also set `vuefire.admin.options.projectId` to the emulator project ID, for example `demo-vuefire`. Without it, the server may not verify the session cookie and renders signed-in users as signed out.

If the Hub is unreachable, the app can fall back to its configured Firebase services. Restart Nuxt if you start or change emulators after Nuxt has loaded. Check the Hub response if a service is missing. A `firebase.json` file alone does not connect the SDK.

For a Hub on another host, set `vuefire.emulators.host` to its hostname. Both the browser and server must be able to reach the reported service addresses. To turn off automatic connection, set `vuefire.emulators` to `false`.

## Production-mode tests

For an isolated test of a production build, set `VUEFIRE_EMULATORS=true` before building and keep the emulators running through the test. For example, in a POSIX shell with the Firebase CLI installed:

```sh
firebase emulators:exec --project demo-vuefire --only firestore \
  "VUEFIRE_EMULATORS=true npm run build"
```

This command stops the emulator after the build. To test the running server, run your build and test script together inside `emulators:exec`. Only the exact string `true` opts in. An explicit `emulators: false` takes precedence. Build again without the flag before deploying.

See [environment variables](./environment-variables.md#Debugging-utilities) for port overrides and [App Check](./app-check.md#Debug-Tokens) for local development.
