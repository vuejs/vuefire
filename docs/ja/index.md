---
layout: 'home'

title: VueFire
titleTemplate: "Vue.js 公式の Firebase バインディング"

hero:
  name: VueFire
  text: "Vue.js 公式の Firebase バインディング"
  tagline: "データが変わっても、Vue や Nuxt のアプリを Firebase と同期させ続けます。"
  image:
    src: /logo.svg
    alt: "VueFire のロゴ"
  actions:
    - theme: brand
      text: "Vue ではじめる"
      link: /ja/guide/getting-started
    - theme: alt
      text: "Nuxt ではじめる"
      link: /ja/nuxt/getting-started
    - theme: alt
      text: "GitHub で見る"
      link: https://github.com/vuejs/vuefire

features:
  - title: "リアルタイムデータ"
    details: "Firestore や Realtime Database を Vue の ref にバインドします。データが変わると VueFire が ref を更新し、コンポーネントがアンマウントされるとリスナーを解除します。"
    link: /ja/guide/realtime-data
    linkText: "データを読み込んで同期する"
  - title: "認証"
    details: "コンポーネントで現在のユーザーを使えます。サインインしたらプロフィールを表示し、サインアウトしたらページを更新します。"
    link: /ja/guide/auth
    linkText: "認証を設定する"
  - title: "Cloud Storage"
    details: "ファイルをアップロードして進捗を表示し、完了したらダウンロードリンクを表示します。"
    link: /ja/guide/storage
    linkText: "ファイルをアップロードする"

footer: "MIT ライセンス | Copyright © 2016-present Eduardo San Martin Morote"
---

<script setup>
import HomeSponsors from '../.vitepress/theme/components/HomeSponsors.vue'
</script>

<HomeSponsors />
