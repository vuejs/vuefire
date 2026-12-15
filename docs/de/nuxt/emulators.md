---
description: Verbinde Nuxt VueFire mit der Firebase Local Emulator Suite und teste Authentifizierung, Daten und Security Rules lokal.
---

# Lokale Emulatoren %{#Local-emulators}%

Mit der Firebase Local Emulator Suite probierst du die Anmeldung aus, bearbeitest Testdaten und testest Security Rules. Nuxt VueFire erkennt laufende Dienste beim Setup des Moduls. Die Emulatoren startet es nicht.

## Zuerst Firebase starten %{#Start-Firebase-first}%

1. [Installiere die Firebase CLI und die Voraussetzungen für die Emulatoren](https://firebase.google.com/docs/emulator-suite/install_and_configure). Führe in deinem Projekt `firebase init emulators` aus und wähle die gewünschten Dienste. Konfiguriere lokale Regeln für die Daten, die du lesen und schreiben möchtest.
2. Verwende eine Demo-Projekt-ID wie `demo-vuefire` sowohl für die CLI als auch für `vuefire.config.projectId`. So bleibt die Übung von echten Projektdaten getrennt. Setze `databaseURL` und `storageBucket`, wenn du diese Dienste testest.
3. Starte in einem Terminal die ausgewählten Emulatoren. Entferne nicht genutzte Dienste aus dem Befehl.

```sh
firebase emulators:start --project demo-vuefire --only auth,firestore,database,storage
```

Sobald die CLI meldet, dass die Emulatoren bereit sind, startest du Nuxt in einem zweiten Terminal.

```sh
npm run dev
```

Achte in den Nuxt-Logs auf `Enabling firestore emulator` und ähnliche Meldungen. Prüfe Projekt und Ports, bevor du Daten schreibst. Füge in der Emulator UI unter `todos` ein Dokument hinzu, bei dem `text` auf `Buy milk` und `done` auf `false` gesetzt ist. Die [gefilterte Liste](./realtime-data.md#Filter-a-Firestore-collection) sollte sich aktualisieren.

## So funktioniert die Erkennung %{#How-discovery-works}%

Während der Entwicklung fragt das Modul den Emulator Hub unter `http://127.0.0.1:4400/emulators` nach Auth, Firestore, Realtime Database, Functions und Storage. Es verbindet sich mit den Diensten, die der Hub meldet. Für die Auth-Composables musst du trotzdem [Auth aktivieren](./auth.md).

Mit [Session-Cookies](./auth.md#Session-Cookie) und ohne Admin-Zugangsdaten setzt du außerdem `vuefire.admin.options.projectId` auf die Projekt-ID des Emulators, zum Beispiel `demo-vuefire`. Ohne sie kann der Server das Session-Cookie möglicherweise nicht prüfen und rendert angemeldete Benutzer als abgemeldet.

Ist der Hub nicht erreichbar, kann die App auf ihre konfigurierten Firebase-Dienste zurückfallen. Starte Nuxt neu, wenn du Emulatoren startest oder änderst, nachdem Nuxt geladen wurde. Prüfe die Antwort des Hubs, wenn ein Dienst fehlt. Eine Datei `firebase.json` allein verbindet das SDK nicht.

Für einen Hub auf einem anderen Host setzt du `vuefire.emulators.host` auf dessen Hostnamen. Sowohl Browser als auch Server müssen die gemeldeten Dienstadressen erreichen können. Um die automatische Verbindung abzuschalten, setzt du `vuefire.emulators` auf `false`.

## Tests im Produktionsmodus %{#Production-mode-tests}%

Für einen isolierten Test eines Produktions-Builds setzt du `VUEFIRE_EMULATORS=true` vor dem Build und lässt die Emulatoren während des Tests laufen. Zum Beispiel in einer POSIX-Shell mit installierter Firebase CLI:

```sh
firebase emulators:exec --project demo-vuefire --only firestore \
  "VUEFIRE_EMULATORS=true npm run build"
```

Dieser Befehl beendet den Emulator nach dem Build. Um den laufenden Server zu testen, führst du dein Build- und dein Testskript gemeinsam innerhalb von `emulators:exec` aus. Nur genau der String `true` aktiviert die Erkennung. Ein explizites `emulators: false` hat Vorrang. Baue vor dem Deployment erneut ohne das Flag.

Port-Überschreibungen findest du unter [Umgebungsvariablen](./environment-variables.md#Debugging-utilities), die lokale Entwicklung mit App Check unter [App Check](./app-check.md#Debug-Tokens).
