---
description: Registriere VueFireAuth, melde Benutzer an und ab, lies den aktuellen Firebase-Benutzer und schütze Routen in Vue Router.
---

# Authentifizierung mit Firebase %{#Firebase-Authentication}%

Mit `VueFireAuth()` verfolgst du den angemeldeten Benutzer, und mit den Methoden von Firebase Auth änderst du die Sitzung. In Nuxt [aktivierst du Auth im Modul](/de/nuxt/auth.md) und nutzt die Helfer, die den Request berücksichtigen.

## Installation %{#Installation}%

Aktiviere in Firebase Authentication einen Anmeldeanbieter. Füge in einer Vue-3-App das Auth-Modul hinzu, wenn du [VueFire registrierst](./getting-started.md#Setup).

```js
// src/main.js
import { createApp } from 'vue'
import { VueFire, VueFireAuth } from 'vuefire'
import { firebaseApp } from './firebase'
import App from './App.vue'

const app = createApp(App)
app.use(VueFire, { firebaseApp, modules: [VueFireAuth()] })
app.mount('#app')
```

## Auth-Instanz %{#Auth-instance}%

Mit `useFirebaseAuth()` greifst du innerhalb von `setup` auf Auth zu. Auf dem Server gibt es `null` zurück. Rufe Anmeldemethoden im Browser als Reaktion auf eine Benutzeraktion auf.

### Anbieter %{#Providers}%

Für die [Anmeldung mit Google](https://firebase.google.com/docs/auth/web/google-signin) aktivierst du den Google-Anbieter und autorisierst die Domain deiner Website. Diese Komponente verwendet ein Popup.

```vue
<script setup>
import { ref } from 'vue'
import { GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth'
import { useCurrentUser, useFirebaseAuth } from 'vuefire'

const auth = useFirebaseAuth()
const user = useCurrentUser()
const message = ref('')

async function toggleSession() {
  if (!auth) return
  message.value = ''
  try {
    if (user.value) await signOut(auth)
    else await signInWithPopup(auth, new GoogleAuthProvider())
  } catch {
    message.value = 'Could not update your session. Please try again.'
  }
}
</script>

<template>
  <p v-if="user === undefined">Checking sign-in…</p>
  <template v-else>
    <p v-if="user">Hello {{ user.displayName || user.email || user.uid }}</p>
    <button @click="toggleSession">{{ user ? 'Sign out' : 'Sign in with Google' }}</button>
  </template>
  <p v-if="message" role="alert">{{ message }}</p>
</template>
```

Für Weiterleitungen importierst du `signInWithRedirect` und `getRedirectResult` aus `firebase/auth`. Starte die Weiterleitung im Klick-Handler und lies ihr Ergebnis, sobald der Browser zurückkehrt. Sieh dir dazu die [Empfehlungen von Firebase zu Weiterleitungen](https://firebase.google.com/docs/auth/web/redirect-best-practices) an.

## Aktueller Benutzer %{#Current-User}%

`useCurrentUser()` gibt ein Ref zurück. Verwende `user.value` in JavaScript und `user` direkt in Templates.

| Wert | Was du anzeigst |
| --- | --- |
| `undefined` | Firebase ermittelt noch die anfängliche Sitzung. |
| `null` | Für diese App ist kein Benutzer verfügbar. Biete die Anmeldung an. |
| Ein Benutzerobjekt | Verwende `uid` für die Identität und `displayName` oder `email` als Beschriftung. |

Verwende den [aktuellen Benutzer als reaktive Quelle](./realtime-data.md#Switch-subscriptions), um Listener zu starten und zu beenden, wenn sich das Konto ändert.

<!-- next -->
Auf `main` (noch nicht veröffentlicht, für VueFire 3.5 geplant) verwirft `VueFireAuth()` beim Abmelden oder Kontowechsel auch die von VueFire gespeicherten Daten. Neue Komponenten beginnen dann nicht mehr damit. Der eigene Cache von Firestore wird nicht geleert. Ein neuer Listener kann daraus noch Dokumente des vorherigen Kontos erhalten, bevor der Server antwortet.

Wenn du SSR selbst einrichtest und der Server die Seite für einen angemeldeten Benutzer rendert, übergib diesen Benutzer im Client an `VueFireAuth(initialUser)`. Verwende bei einem festen Mandanten `VueFireAuth({ tenantId, initialUser })`. VueFire verwirft seine zwischengespeicherten Daten, wenn der konfigurierte Mandant den Benutzer ausschliesst oder die Browsersitzung nicht zu ihm passt. Übergib `useSSRInitialState()` zuerst den Store des ursprünglichen Renderings und danach einen allfälligen Ersatz, da VueFire bei einer abweichenden Sitzung den ersten Payload verwerfen kann. Sende ein einfaches Objekt mit dessen `uid`, `tenantId` und den Feldern, die die Seite anzeigt, etwa `displayName`, denn das Ergebnis von `createServerUser()` lässt sich nicht serialisieren. Nuxt erledigt das für dich.

Verwende `:key="JSON.stringify(user ? [user.tenantId ?? null, user.uid] : null)"`, damit Vue beim Kontowechsel die Komponenten mit kontobezogenen Daten neu einbindet. Der Schlüssel ändert sich auch dann, wenn zwei Mandanten dieselbe UID verwenden.
<!-- end -->

### Warten, bis der Benutzer geladen ist %{#Wait-for-the-user-to-be-loaded}%

Im Browser verfolgt `VueFireAuth()` die Anmeldung. Die Übergabe von `app` an den Guard überträgt die Browsersitzung nicht auf den Server. Erstelle für SSR pro Request eine Vue-App und einen Router. Installiere VueFire im Server-Einstiegspunkt **ohne** `VueFireAuth()`, damit dessen Listener den verifizierten Benutzer nicht überschreibt. Installiere `firebase-admin`, konfiguriere Admin-Zugangsdaten und verwende ein [Firebase-Session-Cookie](https://firebase.google.com/docs/auth/admin/manage-cookies) namens `__session`.

Ab **VueFire 3.4** wird `consola` automatisch installiert.

Wenn du `vuefire/server` mit **VueFire 3.1.9 bis 3.3.0** verwendest, installiere `consola` separat.

Stelle für dieses eigene Beispiel die App, die SSR-Routen und `/api/session` direkt über denselben HTTPS-Server bereit. So erhält er sowohl `__session` als auch das Cookie mit der Browser-ID. [Firebase Hosting](https://firebase.google.com/docs/hosting/manage-cache#using_cookies) leitet bei Rewrites zu Cloud Functions oder Cloud Run nur `__session` weiter. Daher funktioniert dieses Verfahren mit zwei Cookies dort nicht.

Alle Tabs teilen sich `__session`. Nutze lokale Auth-Persistenz für dasselbe Konto in allen Tabs. Verwende `browserSessionPersistence` nicht mit diesem SSR-Ablauf.

Das Popup-Beispiel oben gilt nur für die Anmeldung im Browser. Ersetze für SSR die Aufrufe zum An- und Abmelden durch die folgenden Funktionen und übergib ein CSRF-Token deines Servers. Lass den Benutzer nach dem Cookie-Austausch im Browser angemeldet, damit `VueFireAuth()` und der clientseitige Guard ihn erkennen. Warte vor der Navigation auf beide Schritte. Zeige Fehler an und ermögliche einen erneuten Versuch. Schlägt das Setzen des Cookies nach erfolgreicher Anmeldung fehl, biete einen separaten Button an, der `signInWithSession` mit dem aktuellen Benutzer erneut aufruft. Der Umschaltbutton würde den Benutzer abmelden.

Wenn `__session` abläuft und der Browser noch angemeldet ist, fordere mit derselben Wiederholungsfunktion ein neues Cookie ohne weiteres Popup an. Speichere bei einer ausdrücklichen Abmeldung den Zeitpunkt auf dem Server. Stelle ein neues Cookie nur mit einer verifizierten `auth_time` nach diesem Zeitpunkt aus, da ein anderer Tab den Benutzer noch zwischengespeichert haben kann.

Verlangt der Server eine neuere Anmeldung, biete eine Schaltfläche für `signInWithSession(auth, csrfToken, true)` an. Das Aktualisieren des ID-Tokens allein ändert `auth_time` nicht. Firebase erfasst ganze Sekunden. Fallen An- und Abmeldung in dieselbe Sekunde, behalte den strikten Vergleich bei und wiederhole die Authentifizierung in der nächsten Sekunde.

Verwende in allen Tabs denselben exklusiven Web Lock, bis die Cookie-Antwort und die Änderung in Auth im Browser abgeschlossen sind. Eine zweite Aktion schlägt sofort fehl und kann erneut angeboten werden. Dieses Beispiel benötigt die Web Locks API und `AbortSignal.timeout()` in einem sicheren Kontext. Hole nach einer Zeitüberschreitung vor dem nächsten Versuch ein neues CSRF-Token. Der Server könnte die Änderung bereits gespeichert haben.

```js
// client/session.js
import { GoogleAuthProvider, reauthenticateWithPopup, signInWithPopup, signOut } from 'firebase/auth'

async function updateCookie(idToken, csrfToken) {
  const response = await fetch('/api/session', {
    method: 'POST',
    signal: AbortSignal.timeout(10_000),
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
    body: JSON.stringify({ idToken }),
  })
  if (!response.ok) throw new Error('Could not update the server session')
}

function withSessionLock(action) {
  return navigator.locks.request('vuefire-session', { ifAvailable: true }, (lock) => {
    if (!lock) throw new Error('A session change is in progress')
    return action()
  })
}

export async function signInWithSession(auth, csrfToken, reauthenticate = false) {
  return withSessionLock(async () => {
    const provider = new GoogleAuthProvider()
    let user = auth.currentUser
    if (!user || user.tenantId !== auth.tenantId) {
      user = (await signInWithPopup(auth, provider)).user
    } else if (reauthenticate) {
      await reauthenticateWithPopup(user, provider)
    }
    await updateCookie(await user.getIdToken(reauthenticate), csrfToken)
  })
}

export async function signOutWithSession(auth, csrfToken) {
  return withSessionLock(async () => {
    await updateCookie(null, csrfToken)
    await signOut(auth)
  })
}
```

Implementiere `POST /api/session` in deiner App. Prüfe den Ursprung der Anfrage und das CSRF-Token. Erstelle mit dem Admin SDK aus einem verifizierten ID-Token einer kürzlichen Anmeldung ein Session-Cookie und setze `__session` mit `HttpOnly`, `Secure`, `SameSite=Lax` und `Path=/`. Lass bei `idToken: null` dasselbe Cookie mit `Max-Age=0` ablaufen. Verwende denselben Pfad und dieselbe Domain. Bestätige den Erfolg erst nach dem Setzen oder Löschen des Cookies.

Deaktiviere beide Aktionen während der Anfrage. Damit eine verspätete Antwort keine Sitzung wiederherstellt, behalte eine eigene zufällige Browser-ID in einem `HttpOnly`-Cookie über die Abmeldung hinaus bei. Binde das CSRF-Token an diese ID und eine serverseitige Version. Prüfe und erhöhe die Version beim Speichern atomar und hinterlege im selben Schritt den Hashwert des neuen `__session`-Cookies unter dieser ID und Version. Lösche den Hashwert beim Abmelden. Weise veraltete Anfragen ab und hole für die nächste Aktion ein neues CSRF-Token. Vor `installServerAuth` muss die Middleware Cookies ignorieren, deren Hashwert nicht zum aktuellen Eintrag dieses Browsers passt.

Lies im Server-Einstiegspunkt für jeden Request den verifizierten Benutzer ein.

```js
// server/auth.js
import { getAuth } from 'firebase-admin/auth'
import { VueFire } from 'vuefire'
import {
  AUTH_COOKIE_NAME,
  createServerUser,
  decodeSessionCookie,
  ensureAdminApp,
  VueFireAuthServer,
} from 'vuefire/server'

export async function installServerAuth(app, firebaseApp, cookies) {
  app.use(VueFire, { firebaseApp })
  const admin = ensureAdminApp()
  const claims = await decodeSessionCookie(cookies[AUTH_COOKIE_NAME], admin)
  const user = claims ? createServerUser(await getAuth(admin).getUser(claims.uid)) : null
  VueFireAuthServer(firebaseApp, app, user)
}
```

Rufe im asynchronen Server-Einstiegspunkt `await installServerAuth(app, firebaseApp, cookies)` mit den geparsten Request-Cookies auf, bevor du den Guard registrierst oder die Navigation startest. Bei fehlendem oder ungültigem Cookie ist der Benutzer `null`. Damit kennt der Guard den VueFire-Benutzer. Das Firebase Web SDK wird dadurch auf dem Server nicht angemeldet.

`getCurrentUser()` wartet, bis der anfängliche Zustand feststeht. Registriere einen Guard für Vue Router nach der Installation von VueFire und vor `app.use(router)`, damit er die erste Navigation abdeckt. Das Beispiel setzt einen konfigurierten Router und eine öffentliche Seite `/login` voraus. Übergib die für diesen Request erstellte Vue-App, damit der Guard auch ohne Injektionskontext die richtige Firebase-App findet.

```js
import { getCurrentUser } from 'vuefire'

router.beforeEach(async (to) => {
  if (!to.meta.requiresAuth) return
  const user = await getCurrentUser(undefined, app)
  if (!user) return '/login'
})
```

Ein Guard läuft bei der Navigation. Um auf einer bereits geöffneten Seite auf ein Abmelden zu reagieren, beobachte `useCurrentUser()` in dieser Seite oder in einem Layout. Setze Datenberechtigungen mit [Firebase Security Rules](https://firebase.google.com/docs/rules) durch.

## Auth-Abhängigkeiten anpassen %{#Customize-Auth-dependencies}%

Ersetze `VueFireAuth()` im Array `modules` durch `VueFireAuthWithDependencies()`, wenn du die Persistenz oder den Popup-Resolver selbst steuern musst. Um zum Beispiel eine Browser-Sitzung auf einen Tab zu beschränken, importierst du diese Abhängigkeiten und verwendest `authModule` im Array.

Nutze dieses Beispiel nur für rein clientseitige Authentifizierung. Bei getrennten Konten pro Tab kann SSR über das gemeinsame Cookie Daten eines anderen Nutzers anzeigen.

```js
import { VueFireAuthWithDependencies } from 'vuefire'
import { browserPopupRedirectResolver, browserSessionPersistence } from 'firebase/auth'

const authModule = VueFireAuthWithDependencies({
  dependencies: {
    persistence: [browserSessionPersistence],
    popupRedirectResolver: browserPopupRedirectResolver,
  },
})
```

Für andere Umgebungen sieh dir die [Abhängigkeiten von Firebase Auth](https://firebase.google.com/docs/auth/web/custom-dependencies) an.

## Auth-Mandanten auswählen %{#Choose-an-Auth-tenant}%

Mit VueFire 3.4 setzt du im Browser vor der Anmeldung `auth.tenantId = 'tenant-a'`, auch nach jedem Neuladen. Wenn du `tenantId` änderst, bleibt `auth.currentUser` angemeldet. Verwende pro Mandant eine [eigene Firebase-App mit eindeutigem Namen](https://docs.cloud.google.com/identity-platform/docs/multi-tenancy-authentication) und pro Auth-Instanz einen festen Mandanten. So bleiben gespeicherte Sitzungen getrennt.

Lies für SSR die `tenantId` aus der Serverkonfiguration. Verwende `const tenantAuth = getAuth(admin).tenantManager().authForTenant(tenantId)` zum Prüfen der ID-Tokens, zum Erstellen und Prüfen der Sitzungs-Cookies und für `getUser(uid)`. Greife nie auf ein Projektkonto mit derselben UID zurück. Trenne die `__session`-Cookies der Mandanten, etwa mit einem eigenen Host pro Mandant.

Ersetze für VueFire 3.4 in `installServerAuth()` die Deklarationen von `claims` und `user`. Prüfe das Cookie mit `tenantAuth.verifySessionCookie(cookie, true)` und lade den Benutzer mit `tenantAuth.getUser(claims.uid)`. Fehlt das Cookie oder schlägt die Prüfung fehl, setze `user` auf `null` und überspringe die Benutzerabfrage.

<!-- next -->
Auf `main` (noch nicht veröffentlicht, für VueFire 3.5 geplant) kannst du den Mandanten beim Registrieren von VueFire im Browser festlegen.

```js
app.use(VueFire, {
  firebaseApp,
  modules: [VueFireAuth({ tenantId: 'tenant-a' })],
})
```

`VueFireAuth(initialUser)` funktioniert weiterhin. Bei `VueFireAuthWithDependencies()` übergibst du `tenantId` neben `dependencies`. Gehört ein anfänglicher oder wiederhergestellter Benutzer zu einem anderen oder zu keinem Mandanten, liefert `useCurrentUser().value` den Wert `null`. VueFire lässt die SDK-Sitzung bestehen. Prüfe deshalb `auth.currentUser?.tenantId`, bevor du einen bereits angemeldeten SDK-Benutzer verwendest.

Auf `main` lehnt `decodeSessionCookie()` Mandanten-Cookies ab, wenn du die erwartete Mandanten-ID nicht übergibst. Ersetze im obigen Beispiel in `installServerAuth()` die Deklarationen von `claims` und `user` durch diese Zeilen.

```js
const tenantId = 'tenant-a'
const tenantAuth = getAuth(admin).tenantManager().authForTenant(tenantId)
const claims = await decodeSessionCookie(cookies[AUTH_COOKIE_NAME], admin, true, tenantId)
const user = claims ? createServerUser(await tenantAuth.getUser(claims.uid)) : null
```
<!-- end -->
