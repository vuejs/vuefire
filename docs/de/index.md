---
layout: 'home'

title: VueFire
titleTemplate: "Offizielle Firebase-Bindings für Vue.js"

hero:
  name: VueFire
  text: "Offizielle Firebase-Bindings für Vue.js"
  tagline: "Halte deine Vue- oder Nuxt-App mit Firebase synchron, während sich die Daten ändern."
  image:
    src: /logo.svg
    alt: "VueFire-Logo"
  actions:
    - theme: brand
      text: "Mit Vue starten"
      link: /de/guide/getting-started
    - theme: alt
      text: "Mit Nuxt starten"
      link: /de/nuxt/getting-started
    - theme: alt
      text: "Auf GitHub ansehen"
      link: https://github.com/vuejs/vuefire

features:
  - title: "Echtzeitdaten"
    details: "Binde Firestore oder die Realtime Database an ein Vue-Ref. VueFire aktualisiert es, sobald sich die Daten ändern, und entfernt die Listener, wenn deine Komponente ausgehängt wird."
    link: /de/guide/realtime-data
    linkText: "Daten lesen und synchronisieren"
  - title: "Authentifizierung"
    details: "Nutze den aktuellen Benutzer in deinen Komponenten. Zeige nach der Anmeldung sein Profil und aktualisiere die Seite, sobald er sich abmeldet."
    link: /de/guide/auth
    linkText: "Authentifizierung einrichten"
  - title: "Cloud Storage"
    details: "Lade Dateien hoch, zeige den Fortschritt an und biete nach dem Upload einen Download-Link an."
    link: /de/guide/storage
    linkText: "Eine Datei hochladen"

footer: "MIT-Lizenz | Copyright © 2016–heute Eduardo San Martin Morote"
---

<script setup>
import HomeSponsors from '../.vitepress/theme/components/HomeSponsors.vue'
</script>

<HomeSponsors />
