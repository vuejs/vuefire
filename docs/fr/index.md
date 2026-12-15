---
layout: 'home'

title: VueFire
titleTemplate: "Liaisons Firebase officielles pour Vue.js"

hero:
  name: VueFire
  text: "Liaisons Firebase officielles pour Vue.js"
  tagline: "Gardez votre application Vue ou Nuxt synchronisée avec Firebase à chaque changement de données."
  image:
    src: /logo.svg
    alt: "Logo de VueFire"
  actions:
    - theme: brand
      text: "Commencer avec Vue"
      link: /fr/guide/getting-started
    - theme: alt
      text: "Commencer avec Nuxt"
      link: /fr/nuxt/getting-started
    - theme: alt
      text: "Voir sur GitHub"
      link: https://github.com/vuejs/vuefire

features:
  - title: "Données en temps réel"
    details: "Liez Firestore ou Realtime Database à une ref Vue. VueFire la met à jour quand les données changent et retire les écouteurs quand votre composant est démonté."
    link: /fr/guide/realtime-data
    linkText: "Lire et synchroniser des données"
  - title: "Authentification"
    details: "Utilisez l’utilisateur courant dans vos composants. Affichez son profil quand il se connecte et mettez la page à jour quand il se déconnecte."
    link: /fr/guide/auth
    linkText: "Configurer l’authentification"
  - title: "Cloud Storage"
    details: "Téléversez des fichiers, affichez la progression et proposez un lien de téléchargement une fois le téléversement terminé."
    link: /fr/guide/storage
    linkText: "Téléverser un fichier"

footer: "Licence MIT | Copyright © 2016-aujourd’hui Eduardo San Martin Morote"
---

<script setup>
import HomeSponsors from '../.vitepress/theme/components/HomeSponsors.vue'
</script>

<HomeSponsors />
