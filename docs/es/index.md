---
layout: 'home'

title: VueFire
titleTemplate: "Bindings oficiales de Firebase para Vue.js"

hero:
  name: VueFire
  text: "Bindings oficiales de Firebase para Vue.js"
  tagline: "Mantén tu app de Vue o Nuxt sincronizada con Firebase a medida que cambian los datos."
  image:
    src: /logo.svg
    alt: "Logo de VueFire"
  actions:
    - theme: brand
      text: "Empezar con Vue"
      link: /es/guide/getting-started
    - theme: alt
      text: "Empezar con Nuxt"
      link: /es/nuxt/getting-started
    - theme: alt
      text: "Ver en GitHub"
      link: https://github.com/vuejs/vuefire

features:
  - title: "Datos en tiempo real"
    details: "Vincula Firestore o Realtime Database a un ref de Vue. VueFire lo actualiza cuando cambian los datos y elimina los listeners cuando tu componente se desmonta."
    link: /es/guide/realtime-data
    linkText: "Leer y sincronizar datos"
  - title: "Autenticación"
    details: "Usa el usuario actual en tus componentes. Muestra su perfil cuando inicia sesión y actualiza la página cuando cierra sesión."
    link: /es/guide/auth
    linkText: "Configurar la autenticación"
  - title: "Cloud Storage"
    details: "Sube archivos, muestra el progreso y ofrece un enlace de descarga cuando termina la subida."
    link: /es/guide/storage
    linkText: "Subir un archivo"

footer: "Licencia MIT | Copyright © 2016-presente Eduardo San Martin Morote"
---

<script setup>
import HomeSponsors from '../.vitepress/theme/components/HomeSponsors.vue'
</script>

<HomeSponsors />
