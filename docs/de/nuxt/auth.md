---
description: Aktiviere Firebase Authentication in Nuxt und erkenne angemeldete Benutzer beim serverseitigen Rendering über Session-Cookies.
---

# Authentifizierung in Nuxt %{#Authentication-in-Nuxt}%

Mit `auth: true` verfolgst du die Anmeldung. Damit der Server Benutzer beim SSR erkennt, konfiguriere [Zugangsdaten für das Admin SDK](./getting-started.md#Configuring-the-Admin-SDK) oder starte die [Emulatoren](./emulators.md).

In `nuxt-vuefire` 1.3 rendert der Server ohne beides anonym und die Anmeldung funktioniert im Browser.

Wenn auch ein direkter Request auf eine private Seite den Benutzer erkennen muss, [aktiviere Session-Cookies](#Session-Cookie). Behalte die Firebase-Webkonfiguration aus [Erste Schritte](./getting-started.md#Configuration).

```ts
export default defineNuxtConfig({
  modules: ['nuxt-vuefire'],
  vuefire: {
    config: { /* your Firebase web app settings */ },
    auth: true,
  },
})
```

## Anmelden und abmelden %{#Sign-in-and-sign-out}%

Aktiviere Google als Anbieter in Firebase Authentication und füge die Domain deiner App zu den autorisierten Domains hinzu. Mit dem [Auth-Emulator](./emulators.md) probierst du den Ablauf lokal aus. Das Modul importiert die Benutzer-Helfer automatisch. Anmeldemethoden importierst du aus `firebase/auth`.

```vue
<script setup>
import { GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth'

const auth = useFirebaseAuth()
const user = useCurrentUser()
const message = ref('')

async function toggleSession() {
  if (!auth) return
  message.value = ''
  try {
    if (user.value) {
      await signOut(auth)
    } else {
      await signInWithPopup(auth, new GoogleAuthProvider())
    }
  } catch {
    message.value = 'Could not update your session. Please try again.'
  }
}
</script>

<template>
  <p v-if="user">Signed in as {{ user.displayName || user.email || user.uid }}</p>
  <button @click="toggleSession">{{ user ? 'Sign out' : 'Sign in with Google' }}</button>
  <p v-if="message" role="alert">{{ message }}</p>
</template>
```

`useFirebaseAuth()` gibt auf dem Server `null` zurück. Für reaktive Profildaten verwendest du `useCurrentUser()`. Während der Hydration enthält das anfängliche Profil Felder wie `uid` und `displayName`. Warte im Browser auf Firebase Auth, bevor du Methoden aufrufst, die einen vollständigen Firebase-Benutzer brauchen.

## Eine Route schützen %{#Protect-a-route}%

`getCurrentUser()` wartet auf den anfänglichen Auth-Zustand. Verwende den Nuxt-Auto-Import in einer Komponente, einem Plugin oder einer Route-Middleware, damit der Server den aktuellen Request liest. Ausserhalb dieser Kontexte rufst du es innerhalb von `nuxtApp.runWithContext()` auf.

Aktiviere in einer SSR-App [Session-Cookies](#Session-Cookie), bevor du diese Middleware verwendest. Bei reiner Browser-Authentifizierung setzt du sie auf clientseitig gerenderten Routen ein. Lege `app/middleware/auth.ts` an (`middleware/auth.ts` in Nuxt 3).

```ts
export default defineNuxtRouteMiddleware(async () => {
  const user = await getCurrentUser()
  if (!user) return navigateTo('/login')
})
```

Wende die Middleware auf eine private Seite an, zum Beispiel `app/pages/account.vue`. Lass die Login-Seite öffentlich, um eine Weiterleitungsschleife zu vermeiden.

```vue
<script setup>
definePageMeta({ middleware: ['auth'] })
const user = useCurrentUser()
</script>

<template>
  <p v-if="user">Account {{ user.uid }}</p>
</template>
```

Middleware steuert die Navigation. Den Zugriff auf Daten setzt du mit [Firebase Security Rules](https://firebase.google.com/docs/rules) durch, und in Server-Endpunkten prüfst du die Autorisierung separat. Um auf ein Abmelden zu reagieren, während eine private Seite bereits geöffnet ist, beobachtest du den Benutzer im Setup der Seite.

```ts
watch(user, (current, previous) => {
  if (previous && !current) return navigateTo('/login')
})
```

### Weiterleitung beim Neuladen %{#Redirects-on-reload}%

Wenn du `/account` über `<NuxtLink>` öffnen kannst, aber beim Neuladen oder beim direkten Aufruf auf `/login` landest, prüfe die `routeRules` in `nuxt.config.ts`. Beim Prerendering führt Nuxt die Middleware schon während des Builds aus. Zu diesem Zeitpunkt gibt es keine Benutzersitzung. Die Weiterleitung kann daher auch bei aktivierten Session-Cookies im generierten HTML stehen.

Nimm jede geschützte Route vom Prerendering aus. Auch ohne die Regel `'**': { prerender: true }` kann `nuxt generate` in der Standardkonfiguration einem Link zu `/account` folgen und die Seite vorab rendern.

- Für **SSR** verwendest du `'/account': { prerender: false }`. Dafür brauchst du einen laufenden Nuxt-Server mit [konfiguriertem Admin SDK und aktivierten Session-Cookies](#Session-Cookie).
- Wenn du **Auth nur im Browser** nutzt, verwende `'/account': { prerender: false, ssr: false }`. Bei statischem Hosting sollte eine Rewrite-Regel für `/account` die von Nuxt generierte `200.html` ausliefern. Verwende `index.html` nur für eine [rein clientseitig gerenderte App](./deployment.md#Client-only-app).

## Auth-Abhängigkeiten anpassen %{#Customizing-your-Auth-dependencies}%

```ts
export default defineNuxtConfig({
  vuefire: {
    // Behalte hier die Konfiguration deiner Web-App.
    auth: {
      enabled: true,
      persistence: ['browserSession'],
    },
  },
})
```

- `persistence` ist standardmässig `['indexedDBLocal', 'browserLocal']`. Verwende `browserSession` für eine Persistenz pro Tab oder `inMemory`, um keinen dauerhaften Browserspeicher zu nutzen.
- `popupRedirectResolver` ist standardmässig `'browser'`. Setze ihn nur auf `false`, wenn du keine Anmeldung per Popup oder Weiterleitung nutzt.
- `errorMap` ist in der Entwicklung standardmässig `'debug'` und in Produktion `'prod'`. Setze sie auf `false`, um die explizite Error-Map wegzulassen.

Die zugrunde liegenden SDK-Optionen findest du unter [Abhängigkeiten von Firebase Auth](https://firebase.google.com/docs/auth/web/custom-dependencies).

## Session-Cookie %{#Session-Cookie}%

Aktiviere SSR und [konfiguriere das Admin SDK](./getting-started.md#Configuring-the-Admin-SDK). Das Dienstkonto braucht die Berechtigung, Auth-Benutzer zu lesen und Session-Cookies zu erstellen. Wenn du Remote-Signierung verwendest, aktiviere die IAM Service Account Credentials API und erteile die passende Signierberechtigung, wie im [Leitfaden von Firebase zu Custom Tokens](https://firebase.google.com/docs/auth/admin/create-custom-tokens#iam_api_not_enabled) beschrieben.

```ts
export default defineNuxtConfig({
  vuefire: {
    // Behalte hier die Konfiguration deiner Web-App und die Einstellungen für das Admin SDK.
    auth: { enabled: true, sessionCookie: true },
  },
})
```

Das Modul sendet ein frisches ID-Token per POST an `/api/__session` und speichert die daraus entstehende Sitzung im Cookie `__session`. Beim nächsten Seiten-Request prüft der Server das Cookie vor dem Rendern. Durch Abmelden wird es gelöscht.

<!-- next -->
**Auth-Mandanten auf `main` (unveröffentlicht, für Nuxt VueFire 1.4 und VueFire 3.5 geplant).** Nuxt VueFire 1.3 prüft Cookies auf Projektebene. Wenn du mit VueFire 3.4 Mandantensitzungen verwendest, aktualisiere beide Pakete zusammen. Aktualisierst du nur Core, kann der Server angemeldeten Benutzern beim SSR eine Gastansicht anzeigen.

Lege pro Deployment eine feste `tenantId` in `nuxt.config.ts` fest. Browser und Server verwenden sie für die Anmeldung und die Sitzungsprüfung. Übernimm die Mandanten-ID nie aus einer Clientanfrage. Verwende pro Mandant einen eigenen Host und beschränke `__session` auf diesen Host.

Für Sitzungs-Cookies müssen die Web-App und das Admin SDK zur Laufzeit dasselbe Firebase-Projekt verwenden. Unterscheiden sich `config.projectId` und `admin.options.projectId` nach Anwendung der Umgebungsvariablen, stellt der Server keine Sitzung aus und rendert die Seite für Gäste. Fehlt `admin.options.projectId`, prüfe auch das Projekt aus `FIREBASE_CONFIG`.

```ts
export default defineNuxtConfig({
  vuefire: {
    // Behalte hier die Konfiguration deiner Web-App und die Einstellungen für das Admin SDK.
    auth: { tenantId: 'tenant-a', sessionCookie: true },
  },
})
```

Lass `sessionCookie` weg, wenn du die Anmeldung nur im Browser brauchst. Ohne `tenantId` akzeptiert der Server nur Projektsitzungen. Stellt Firebase einen Benutzer ausserhalb des konfigurierten Mandanten wieder her, liefert `useCurrentUser().value` den Wert `null`. Der Benutzer bleibt im SDK angemeldet. Prüfe `auth.currentUser?.tenantId`, bevor du den SDK-Benutzer direkt verwendest.

Entfernst du `tenantId` auf demselben Host, kann `useCurrentUser()` im Browser weiterhin den bisherigen Mandantenbenutzer anzeigen, während der Server einen Gast sieht. Prüfe die Mandantenzugehörigkeit auch in der Middleware.

Verknüpfe ein anonymes Konto im ursprünglichen Mandanten vor dem Abmelden und vor dem Ändern oder Entfernen von `tenantId` mit einer [Anmeldemethode](https://firebase.google.com/docs/auth/web/anonymous-auth). Verwende dazu `await linkWithCredential(user, credential)` und melde den Benutzer erst nach erfolgreicher Verknüpfung ab. Für die erneute Anmeldung muss die ursprüngliche `tenantId` konfiguriert sein. Hast du sie bereits geändert oder entfernt, stelle den ursprünglichen Wert vor der Verknüpfung oder erneuten Anmeldung wieder her. Die Verknüpfung überträgt keine Daten in einen anderen Mandanten.

Nach einer Weiterleitung kann Firebase den Benutzer anmelden, bevor der Server das Sitzungscookie setzt. Scheitert das Setzen des Cookies oder läuft die Frist ab, bricht Nuxt den Start ab. Im Browser kann der Benutzer angemeldet bleiben, während SSR einen Gast oder die vorherige Sitzung erkennt. Prüfe den Sitzungsendpunkt und lade die Seite für einen neuen Versuch erneut.

Wenn eine Weiterleitung fehlschlägt und Firebase einen Gast wiederherstellt, löscht Nuxt die für SSR verwendete Sitzung nur bei unverändertem Cookie. Lege den Sitzungsendpunkt möglichst innerhalb des Cookie-Pfads an. Andernfalls leite die interne `POST`-Anfrage unterhalb des gerenderten Seitenpfads an Nuxt weiter, damit es das Cookie in derselben Anfrage prüfen und löschen kann.

Stelle zuerst den neuen Sitzungsendpunkt und dann den neuen Client bereit. Ein älterer Server kann `X-VueFire-Verify-Only: 1` ignorieren und `__session` setzen, bevor Firebase die Anmeldung per Weiterleitung bestätigt. SSR kann den Benutzer dann als angemeldet anzeigen, selbst wenn die Anmeldung im Browser scheitert. Bei einem Rollback stellst du zuerst den vorherigen Client wieder her. Behalte den neuen Endpunkt bei, bis alle Tabs mit dem neueren Client neu geladen oder geschlossen wurden.

Bei aktiven Sitzungscookies musst du vor einem Wechsel zwischen Mandanten oder zwischen Mandanten- und Projektkonten den wiederhergestellten Benutzer mit `await signOut(auth)` abmelden. Sobald Firebase den Benutzer in `auth.currentUser` wiederhergestellt hat, blockiert VueFire den direkten Wechsel mit `auth/login-blocked`. Melde dich vor `signInWithRedirect` ab, da Firebase die Weiterleitung bereits vor der Wiederherstellung verarbeiten kann. Firebase kann einen bereits angemeldeten anonymen Benutzer ohne neuen Anmeldeversuch zurückgeben.

Wenn ein Reverse-Proxy `/api` belegt, kannst du auf `main` (noch nicht veröffentlicht) `auth: { sessionCookie: { endpoint: '/mint' } }` setzen. Der Pfad muss mit `/` beginnen und ist relativ zu `app.baseURL` in Nuxt. Verwende in jedem Pfadsegment nur ASCII-Buchstaben, Ziffern, Unterstriche und Bindestriche. Leite den resultierenden Pfad auf demselben Origin an Nuxt weiter. Name und Pfad des Cookies bleiben gleich.

Leite bei einem Pfadwechsel oder Rollback `POST`-Anfragen auf dem alten und dem neuen Pfad an den Session-Handler weiter, bis alle offenen Tabs neu geladen wurden. Ältere Clients können eine HTML-Ersatzseite mit Status `200` als erfolgreiche Abmeldung werten. Das Session-Cookie bleibt dabei bestehen.
<!-- end -->

Warte mit der nächsten An- oder Abmeldung, bis die vorherige abgeschlossen ist.

**Ab `nuxt-vuefire` 1.3.0** lehnt Firebase eine Anmeldung mit `auth/login-blocked` ab, wenn eine neuere An- oder Abmeldung sie überholt, während das Modul die Cookie-Anfrage vorbereitet. Solange Firebase noch die Anmeldedaten prüft, kann das Modul die Anmeldung nicht abbrechen. Behandle den Fehler vor der Weiterleitung.

Standardmässig verwendet das Cookie `secure: true`, `httpOnly: true`, `sameSite: 'lax'` und `path: '/'`. Die Firebase-Sitzung dauert fünf Tage. Ein Optionsobjekt mit `maxAge` in Sekunden ändert nur die Lebensdauer des Cookies im Browser. Ein länger gültiges Cookie kann die Firebase-Sitzung nicht verlängern.

**Die Prüfung auf Widerruf ist standardmässig aktiv.** Die Verifizierung fügt für gültige Cookies eine Benutzerabfrage hinzu. Eine widerrufene Sitzung, ein deaktivierter oder gelöschter Benutzer oder eine fehlgeschlagene Verifizierung führen zu einem Rendering im abgemeldeten Zustand. Mit `sessionCookie: { checkRevoked: false }` überspringst du diese Abfrage; widerrufene Sitzungen bleiben dann unter Umständen bis zu ihrem Ablauf nutzbar. Neue Sitzungen werden immer auf Widerruf geprüft. `decodeSessionCookie()` aus `vuefire/server` verwendet denselben Standard. Sieh dir dazu die [Sitzungsverwaltung von Firebase](https://firebase.google.com/docs/auth/admin/manage-cookies) an.

## Den Session-Endpunkt prüfen %{#Check-the-session-endpoint}%

Melde dich an, lade eine geschützte Seite neu und melde dich dann ab. Prüfe den Status von `POST /api/__session` im Netzwerk-Panel des Browsers. Protokolliere keine Tokens oder Cookies.

<!-- next -->
Prüfe beim benutzerdefinierten Endpunkt auf `main` stattdessen `POST /mint`. Mit `app.baseURL` auf `/store/` lautet der Aufruf `POST /store/mint`.

Der Client auf `main` akzeptiert beim Setzen des Cookies nur `201` und beim Löschen nur `204`. Wenn die An- oder Abmeldung blockiert wird, lade die App neu und versuche es erneut.
<!-- end -->

| HTTP-Status | Bedeutung |
| --- | --- |
| 201 | Der Server hat ein Session-Cookie gesetzt. |
| 204 | Der Server hat das Cookie beim Abmelden gelöscht. |
| 401 | Das ID-Token war ungültig oder wurde vor mehr als fünf Minuten ausgestellt. Melde dich erneut an, um ein frisches Token zu erhalten. |
| 403 | Prüfe den JSON-Content-Type und die Request-Header für Same-Origin. |
| 404 | Prüfe, ob SSR, Auth, `sessionCookie` und Admin-Zugangsdaten oder die Emulator-Erkennung aktiviert waren, als Nuxt die App gebaut hat. |
| 500 | Prüfe die Konfiguration und die Berechtigungen des Admin SDK. Bei unerwarteten Verifizierungsfehlern bleibt das bestehende Cookie erhalten. |

Hinter einem Reverse Proxy leitest du den ursprünglichen Host und das Protokoll in `X-Forwarded-Host` und `X-Forwarded-Proto` weiter. Das Modul verwendet sie beim Vergleich der Origins, wenn der Browser `Sec-Fetch-Site` weglässt.
