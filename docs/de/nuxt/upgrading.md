---
description: Aktualisiere auf nuxt-vuefire 1.2 mit VueFire 3.3 und prüfe Node.js-Anforderungen, Modulkonfiguration und serverseitiges Rendering.
---

# Upgrade auf Nuxt VueFire 1.2 %{#Upgrade-to-Nuxt-VueFire-1-2}%

<!-- next -->
Um [Nuxt VueFire 1.3 (unveröffentlicht)](./getting-started.md#Installation) zu testen, folge der Installationsanleitung anstelle des Befehls für die stabile Version weiter unten.
<!-- end -->

Prüfe deine Nuxt-Version direkt. `nuxt-vuefire@1.2.0` gab Nuxt 3.1.0 als Mindestversion an.

<!-- next -->
**Nuxt VueFire 1.3 (noch nicht veröffentlicht)** prüft, ob Nuxt 3.6.2 oder neuer installiert ist.
<!-- end -->

Unterschreitet deine Nuxt-Version die vom installierten Modul angegebene Mindestversion, deaktiviert Nuxt VueFire und meldet „Module `vuefire` is disabled“. Ein expliziter Import wie `import { useCurrentUser } from '#imports'` kann dann den Build verhindern.

Prüfe deine App in der Entwicklung und in Produktion. Wenn du Firestore verwendest, lade eine serverseitig gerenderte Seite neu und prüfe, ob Timestamps nach der [Hydration](./ssr.md#What-runs-where) noch ihre Methoden haben.

Aktualisiere `nuxt-vuefire` und `vuefire` gemeinsam. Das Modul 1.2 setzt Node.js 22 oder neuer und ein stabiles VueFire-Release ab 3.3.0 voraus. Prüfe die [Installationsvoraussetzungen](./getting-started.md#Installation) für deine lokalen, CI- und Deployment-Laufzeitumgebungen.

Für das Upgrade von 1.1.x auf 1.2.0 installiere die folgenden Versionen. Wenn du bereits 1.2.0 verwendest, überspringe diesen Befehl.

```sh
npm install nuxt-vuefire@1.2.0 vuefire@3.3.0
```

Diese Releases bringen Unterstützung für Firebase 13 und Firebase Admin 14. Du kannst eine bestehende SDK-Version behalten, wenn sie in die [Versionsbereiche der Peer-Dependencies](./getting-started.md#Installation) fällt.

## Code prüfen, der auf dem Server läuft %{#Check-code-that-runs-on-the-server}%

- Rufe `useCurrentUser()` und `getCurrentUser()` im aktuellen Nuxt-Kontext auf. Verschiebe Aufrufe auf Modulebene in Setup, Middleware oder Plugins.
- Verwende das hydrierte Profil für die Anzeige. Code, der ein ID-Token liest oder Methoden des Firebase-Benutzers aufruft, muss auf die Auth-Instanz im Browser warten. Der SSR-Payload des Benutzers enthält keine Tokens und keinen API-Schlüssel mehr.
- Wenn du SSR außerhalb von Nuxt manuell umsetzt, lies die [Migrationshinweise zu VueFire 3.3](https://github.com/vuejs/vuefire/blob/v3.3.0/CHANGELOG.md). Das Nuxt-Modul stellt die Vue-App für die Request-Isolation bereits bereit.

## Sitzungen und Deployment prüfen %{#Check-sessions-and-deployment}%

1. Stelle sicher, dass der Server Benutzer aus Firebase Auth lesen kann. Die [Prüfung auf widerrufene Sitzungen](./auth.md#Session-Cookie) ist standardmäßig aktiviert.
2. Passe Code an, der Antworten von `/api/__session` auswertet. Veraltete Tokens liefern jetzt `401`, und Fehler beim Erstellen des Cookies liefern `500`. Browser-Requests müssen JSON vom selben Origin senden. Leite hinter einem Reverse Proxy `X-Forwarded-Host` und `X-Forwarded-Proto` weiter, damit die [Origin-Prüfung](./auth.md#Check-the-session-endpoint) den öffentlichen Host sieht.
3. Lade eine authentifizierte Seite neu und prüfe, ob `Cache-Control: private, no-store` gesetzt ist. Melde dich ab und lade erneut, um sicherzustellen, dass die privaten Daten verschwunden sind.
4. Ersetze in privaten Tests im Produktionsmodus `VUEFIRE_EMULATORS=1` durch `VUEFIRE_EMULATORS=true`. Entferne das Flag für das Deployment. Produktions-Builds ignorieren die Debug-Einstellungen von App Check.

Die vollständige Versionsgeschichte findest du im [Changelog von Nuxt VueFire](https://github.com/vuejs/vuefire/blob/nuxt-vuefire%401.2.0/packages/nuxt/CHANGELOG.md).
