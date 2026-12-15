---
layout: 'home'

title: VueFire
titleTemplate: Official Firebase bindings for Vue.js

hero:
  name: VueFire
  text: Official Firebase bindings for Vue.js
  tagline: Keep your Vue or Nuxt app in sync with Firebase as data changes.
  image:
    src: /logo.svg
    alt: VueFire logo
  actions:
    - theme: brand
      text: Start with Vue
      link: /guide/getting-started
    - theme: alt
      text: Start with Nuxt
      link: /nuxt/getting-started
    - theme: alt
      text: View on GitHub
      link: https://github.com/vuejs/vuefire

features:
  - title: Realtime data
    details: Bind Firestore or Realtime Database to a Vue ref. VueFire updates it as data changes and cleans up listeners when your component unmounts.
    link: /guide/realtime-data
    linkText: Read and sync data
  - title: Authentication
    details: Use the current user in your components. Show their profile when they sign in and update the page when they sign out.
    link: /guide/auth
    linkText: Set up authentication
  - title: Cloud Storage
    details: Upload files, show progress and display a download link when the upload finishes.
    link: /guide/storage
    linkText: Upload a file

footer: MIT Licensed | Copyright © 2016-present Eduardo San Martin Morote
---

<script setup>
import HomeSponsors from './.vitepress/theme/components/HomeSponsors.vue'
</script>

<HomeSponsors />
