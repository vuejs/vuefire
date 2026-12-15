---
description: Wähle statisches Hosting oder einen Server für deine Nuxt-App und konfiguriere den Firebase-Zugriff für die Deployment-Umgebung.
---

# Eine Nuxt-App deployen %{#Deploy-a-Nuxt-app}%

Wähle das Deployment danach, wann jede Seite Firebase-Daten braucht. Statisches Hosting eignet sich für öffentliche Seiten und für Firebase-Zugriffe im Browser. Personalisiertes serverseitiges Rendering und `/api/__session` erfordern einen laufenden Nuxt-Server.

| Was du brauchst | Wo du anfängst |
| --- | --- |
| Öffentliche Seiten, die zur Build-Zeit generiert werden | [Statisches Hosting](#Static-hosting) |
| Eine Single-Page-App, die Firebase im Browser liest | [Reines Client-Deployment](#Client-only-app) |
| Eine andere erste Antwort für jeden Besucher | [Server-Deployment](#Server-deployment) |
| Öffentliche und private Seiten in einer App | [Route Rules](#Route-Rules) |

<a id="Spark-plan"></a>

## Statisches Hosting %{#Static-hosting}%

Generiere die App und lass deinen Hosting-Anbieter auf `.output/public` zeigen.

```sh
npx nuxt generate
```

Vorgerenderte Seiten enthalten die Daten, die während des Builds verfügbar waren. Beschränke sie auf öffentliche Inhalte. Sobald der Browser die Seite hydriert hat, kann VueFire auf spätere Änderungen hören.

Für [Firebase Hosting](https://firebase.google.com/docs/hosting/quickstart) konfigurierst du das öffentliche Verzeichnis in `firebase.json`. Prüfe das ausgewählte Projekt und die Website, bevor du veröffentlichst. Um nur Hosting zu deployen, verwendest du `firebase deploy --only hosting`. Sieh dir dazu das [Beispiel für den Spark-Tarif](https://github.com/posva/nuxt--vuefire-example-spark-plan) an.

### Reine Client-App %{#Client-only-app}%

Setze `ssr: false` in `nuxt.config.ts` und führe `npx nuxt generate` aus. Konfiguriere den Host so, dass er für clientseitige Routen `index.html` ausliefert, damit ein direkter Aufruf einer verschachtelten URL funktioniert. Verwende auf einem rein statischen Host Auth im Browser ohne Session-Cookies.

<a id="Blaze-plan"></a>

## Server-Deployment %{#Server-deployment}%

Für einen [Node-Server](https://nuxt.com/docs/4.x/getting-started/deployment) verwendest du Node.js 22 oder neuer. Konfiguriere die [Umgebung](./environment-variables.md) vor dem Build. Mit dem Standard-Preset für Node kannst du das Ergebnis lokal testen.

```sh
npm run build
node .output/server/index.mjs
```

Folge auf **Firebase App Hosting** dem [Leitfaden von Nuxt zum Deployment auf Firebase](https://nuxt.com/deploy/firebase). Für Server-Plugins, die das Dienstkonto der Laufzeitumgebung nutzen, setzt du `vuefire.useRole: true` und prüfst die Berechtigungen des Kontos. Teste das [Erstellen von Sitzungen](./auth.md#Check-the-session-endpoint) auf dem deployten Origin.

### Firebase Hosting mit Cloud Functions %{#Firebase-Hosting-with-Cloud-Functions}%

Wenn du den Server in Cloud Functions hostest, verwende das Firebase-Preset von Nitro und konfiguriere Hosting-Rewrites auf deine Funktion. Folge den [Anleitungen zum Nuxt-Preset](https://nuxt.com/deploy/firebase) für Ausgabepfade, Region und Laufzeitumgebung. Sieh dir dazu das [Beispiel für den Blaze-Tarif](https://github.com/posva/nuxt--vuefire-example-blaze-plan) an.

```sh
npx nuxt build --preset=firebase
```

### Eigenes Nitro-Preset %{#Custom-Nitro-Preset}%

Wenn dein Projekt einen eigenen Einstiegspunkt mitbringt, wählst du dieses Preset in `nitro.preset`, statt `--preset=firebase` zu übergeben. Prüfe, ob der Name der exportierten Funktion zu deinem Hosting-Rewrite passt. Baue und teste genau dieses Preset, bevor du deployst.

## Route Rules %{#Route-Rules}%

Rendere eine öffentliche Seite nur dann vor, wenn jeder Besucher denselben anfänglichen Inhalt sehen soll. Lass personalisierte Routen mit Sitzungsprüfung auf dem Server oder rendere sie im Browser.

```ts
export default defineNuxtConfig({
  routeRules: {
    '/about': { prerender: true },
    '/dashboard/**': { ssr: false },
  },
})
```

## Ein Release überprüfen %{#Verify-a-release}%

- Öffne eine öffentliche URL direkt und prüfe, ob die erste Antwort den erwarteten Inhalt hat.
- Melde dich an und lade eine geschützte Route neu. Prüfe, ob authentifizierte Antworten `Cache-Control: private, no-store` enthalten und ob dein Proxy das beachtet.
- Melde dich ab und rufe diese Route erneut auf. Prüfe, ob sie weiterleitet oder Inhalte für abgemeldete Benutzer zeigt.
- Überprüfe das vorgesehene Firebase-Projekt und stelle sicher, dass der deployte Build keine Emulator-Adressen und keine Debug-Tokens für App Check enthält.
