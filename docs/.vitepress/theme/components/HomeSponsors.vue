<template>
  <div class="sponsors_outer">
    <div>
      <HomeSponsorsGroup
        v-if="sponsors.platinum.length"
        name="platinum"
        size="96"
      />

      <HomeSponsorsGroup v-if="sponsors.gold.length" name="gold" size="38" />

      <HomeSponsorsGroup
        v-if="sponsors.silver.length"
        name="silver"
        size="24"
      />

      <div class="cta">
        <a class="become-sponsor" href="https://github.com/sponsors/posva">{{
          translations[site.lang] || translations.en
        }}</a>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import HomeSponsorsGroup from './HomeSponsorsGroup.vue'
import sponsors from './sponsors.json'
import { useData } from 'vitepress'

const { site } = useData()
const translations: Record<string, string> = {
  en: 'Become a Sponsor!',
  'zh-Hans': '成为赞助者！',
  de: 'Sponsor werden!',
  fr: 'Devenir sponsor !',
  ja: 'スポンサーになる',
  es: '¡Hazte patrocinador!',
}
</script>

<style scoped>
.sponsors_outer {
  text-align: center;
  padding: 35px 40px 45px;
  background-color: var(--vp-c-bg-accent);
  /* transition when toggling dark mode */
  transition:
    background-color 300ms ease-in-out,
    color 300ms ease-in-out;
}

.cta {
  margin-top: 2rem;
}
</style>
