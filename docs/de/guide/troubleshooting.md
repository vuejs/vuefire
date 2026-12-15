---
description: Finde mit einem kleinen lokalen Beispiel die Ursache für leere Ergebnisse, verweigerte Lesezugriffe, Anmeldeprobleme und Hydration-Fehler in VueFire.
---

# Fehlerbehebung in VueFire %{#Troubleshoot-VueFire}%

Beginne mit einer kleinen Komponente und einem bekannten Datensatz. Reproduziere das Problem mit den [lokalen Emulatoren](/de/cookbook/prototyping.md) oder einem Testprojekt, bevor du Regeln oder Zugangsdaten änderst.

## Eine Liste ist leer %{#A-list-is-empty}%

1. Prüfe zuerst `pending` und `error`. Ein leeres Array kann bedeuten, dass der erste Lesevorgang noch läuft oder der Zugriff verweigert wurde. Sieh dir dazu die [Ladezustände](/de/cookbook/loading-state.md) an.
2. Überprüfe Projekt-ID und Datenbank. Eine Firestore-Collection namens `todos` und ein Pfad `todos` in der Realtime Database sind unterschiedliche Quellen.
3. Vergleiche die Abfrage mit einem Datensatz, den du lesen darfst. Ein Boolean-Filter auf `false` schließt den String `"false"` und fehlende Felder aus. Prüfe in der Firebase-Fehlermeldung, ob Indizes erforderlich sind.

## Ein Schreibvorgang verschwindet %{#A-write-disappears}%

Wenn du ein Vue-Ref änderst, werden die Daten nicht in Firebase gespeichert. Verwende einen [Schreibvorgang des SDK](./writing-data.md) und warte auf sein Promise. Ein abgelehnter Schreibvorgang kann kurz in einem lokalen Listener erscheinen, bevor Firebase ihn zurückrollt. Behandle Fehler beim Schreiben getrennt von Fehlern beim Lesen.

## Die Navigation zeigt das vorherige Dokument %{#Navigation-shows-the-previous-document}%

Wenn du eine Dokumentreferenz nur einmal erstellst, hält sie den aktuellen Routenparameter fest. Übergib der Bindung ein Computed Ref oder einen Getter, damit sie das Abonnement wechseln kann. Gib `null` zurück, bis die ID verfügbar ist. Sieh dir dazu [Abonnements wechseln](./realtime-data.md#Switch-subscriptions) an.

## Die Authentifizierung fehlt nach dem Neuladen %{#Authentication-is-missing-on-reload}%

Installiere `VueFireAuth()` vor der ersten Navigation. Warte auf `getCurrentUser()`, bevor du über eine Weiterleitung entscheidest. Ein Server kann den lokalen Auth-Zustand des Browsers nicht lesen. Prüfe in Nuxt die [Session-Cookies](/de/nuxt/auth.md#Session-Cookie).

## Das Server-HTML weicht vom Browser ab %{#Server-HTML-differs-from-the-browser}%

Prüfe, ob jeder Request eine eigene Vue-App besitzt, ob der Client den Zustand vor dem Einhängen wiederherstellt und ob Abfragen [unterschiedliche SSR-Schlüssel](./ssr.md#Manual-SSR-keys) verwenden. Bewahre keine privaten Daten in einem gemeinsam genutzten Ref auf Modulebene auf.

## Eine Datei lässt sich nicht herunterladen %{#A-file-does-not-download}%

Überprüfe `storageBucket`, den Objektpfad einschließlich Groß- und Kleinschreibung und die Leseberechtigungen des Benutzers. Wenn du das Objekt außerhalb der App ersetzt hast, rufe `refresh()` an der [URL-Bindung](./storage.md#Downloading-Files) auf.

## Ein reproduzierbares Problem melden %{#Report-a-reproducible-problem}%

Gib die Versionen von Vue, VueFire, Firebase und gegebenenfalls Nuxt an, dazu die kleinste Komponente, die das Problem zeigt, den Rendering-Modus und das erwartete Ergebnis. Entferne private Daten, Tokens und Zugangsdaten von Dienstkonten, bevor du [ein Issue eröffnest](https://github.com/vuejs/vuefire/issues).
