---
layout: 'home'

title: VueFire
titleTemplate: "Vue.js 官方 Firebase 绑定库"

hero:
  name: VueFire
  text: "Vue.js 官方 Firebase 绑定库"
  tagline: "数据变化时，让你的 Vue 或 Nuxt 应用与 Firebase 保持同步。"
  image:
    src: /logo.svg
    alt: "VueFire 标志"
  actions:
    - theme: brand
      text: "用 Vue 开始"
      link: /zh/guide/getting-started
    - theme: alt
      text: "用 Nuxt 开始"
      link: /zh/nuxt/getting-started
    - theme: alt
      text: "在 GitHub 上查看"
      link: https://github.com/vuejs/vuefire

features:
  - title: "实时数据"
    details: "将 Firestore 或 Realtime Database 绑定到 Vue ref。数据变化时 VueFire 会更新它，并在组件卸载时清理监听器。"
    link: /zh/guide/realtime-data
    linkText: "读取并同步数据"
  - title: "身份验证"
    details: "在组件中使用当前用户。用户登录时显示其资料，退出登录时更新页面。"
    link: /zh/guide/auth
    linkText: "设置身份验证"
  - title: "Cloud Storage"
    details: "上传文件、显示上传进度，并在上传完成后提供下载链接。"
    link: /zh/guide/storage
    linkText: "上传文件"

footer: "MIT 许可 | 版权所有 © 2016-至今 Eduardo San Martin Morote"
---

<script setup>
import HomeSponsors from '../.vitepress/theme/components/HomeSponsors.vue'
</script>

<HomeSponsors />
