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
        <a
          v-for="user in maintainers"
          :key="user"
          class="become-sponsor"
          :href="`https://github.com/sponsors/${user}`"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linejoin="round"
            />
          </svg>
          {{ theme.sponsors.action.replace('{user}', '@' + user) }}
        </a>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import HomeSponsorsGroup from './HomeSponsorsGroup.vue'
import sponsors from './sponsors.json'
import { useData } from 'vitepress'

const { theme } = useData()
const maintainers = ['posva', 'Tkkg1994']
</script>

<style scoped>
.sponsors_outer {
  text-align: center;
  padding: 35px 0 45px;
  background-color: var(--vp-c-bg-accent);
  /* transition when toggling dark mode */
  transition:
    background-color 300ms ease-in-out,
    color 300ms ease-in-out;
}

.cta {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 12px;
  margin-top: 2rem;
}

.cta .become-sponsor {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 44px;
  padding: 8px 16px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-brand-1);
  font-size: 15px;
  font-weight: 600;
  text-decoration: none;
}

.cta .become-sponsor:hover {
  border-color: currentColor;
  background: var(--vp-c-brand-soft);
}

@media (max-width: 540px) {
  .cta {
    display: grid;
    justify-content: stretch;
    max-width: 300px;
    margin-inline: auto;
  }
}
</style>
