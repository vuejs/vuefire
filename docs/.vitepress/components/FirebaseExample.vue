<template>
  <div class="tab-container vp-adaptive-theme" :id="id">
    <nav ref="nav" :aria-label="theme.examples.label">
      <button
        :id="id + '_firestore'"
        :class="selectedTab && 'is-selected'"
        :title="theme.examples.firestore"
        :aria-pressed="selectedTab === 1"
        @focus="selectOnFocus(1, $event)"
        @click="select(1)"
        :disabled="disable == 1"
      >
        <firestore-logo aria-hidden="true" />
        Firestore
      </button>
      <button
        :id="id + '_rtdb'"
        :class="!selectedTab && 'is-selected'"
        :title="theme.examples.database"
        :aria-pressed="selectedTab === 0"
        @focus="selectOnFocus(0, $event)"
        @click="select(0)"
        :disabled="disable == 0"
      >
        <rtdb-logo aria-hidden="true" />
        Realtime Database
      </button>
    </nav>
    <section>
      <!-- the key forces recreation of the slot child instead of reusing it -->
      <keep-alive>
        <div class="tab-content" :key="selectedTab">
          <component :is="$slots.default()[selectedTab]" />
          <!-- <SlotSelector :slot="$slots.default[selectedTab]" /> -->
        </div>
      </keep-alive>
    </section>
  </div>
</template>

<script>
import 'focus-visible'
import { useData } from 'vitepress'
import RtdbLogo from './RtdbLogo.vue'
import FirestoreLogo from './FirestoreLogo.vue'

const sharedState = {
  selectedTab: 1, // defaults to Firestore examples
}

let id = 0

export default {
  setup() {
    const { theme } = useData()
    return { theme }
  },
  emits: ['update:database'],
  props: {
    database: { type: Number, default: 1 },
    standalone: Boolean,
    id: {
      type: String,
      default: () => `code-example-${id++}`,
    },
    disable: {
      type: String,
    },
  },
  data() {
    return this.standalone ? { selectedTab: this.database } : sharedState
  },

  methods: {
    selectOnFocus(i, event) {
      if (this.standalone) return
      if (!event.relatedTarget || event.relatedTarget.tagName !== 'A') return
      this.selectedTab = i
      // NOTE: only works on Chrome. using $nextTick doesn't change anything
      window.scrollBy(0, -70)
    },

    // select a tab and keep the scroll position
    async select(i) {
      this.selectedTab = i
      // Only linked examples can change the height of earlier code blocks.
      if (this.standalone) {
        this.$emit('update:database', i)
        return
      }
      const offset = this.$refs.nav.offsetTop - window.scrollY
      await this.$nextTick()
      window.scrollTo(0, this.$refs.nav.offsetTop - offset)
    },
  },

  components: {
    FirestoreLogo,
    RtdbLogo,
    SlotSelector: {
      functional: true,
      render: (h, { props }) => props.slot,
    },
  },
}
</script>

<style>
.tab-container > nav {
  display: flex;
  align-items: flex-end;
  justify-content: flex-end;
  min-height: 2.75rem;
}

.tab-content [class^='language-'] {
  margin-top: 0;
}

@media (max-width: 419px) {
  .tab-container > nav {
    margin: 0 -1.5rem 0;
  }
}

.tab-container > nav > button {
  display: flex;
  align-items: center;
  min-height: 2.75rem;
  gap: 0.375rem;
  padding: 0 0.75rem;
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--vp-c-text-2);
  border-radius: 6px 6px 0 0;
}

.tab-container > nav > button svg {
  width: 20px;
  height: 20px;
  fill: currentColor;
}

.tab-container > nav > button:focus-visible {
  outline: 2px solid var(--vp-c-brand-1);
  outline-offset: -2px;
}

.tab-container > nav > button:enabled:hover {
  color: var(--vp-c-brand-1);
}

.tab-container > nav > button:disabled {
  opacity: 0.55;
}

.tab-container > nav > button.is-selected {
  background-color: var(--vp-code-block-bg);
  color: var(--vp-c-brand-1);
  box-shadow: inset 0 2px var(--vp-c-brand-1);
}

@media (max-width: 359px) {
  .tab-container > nav > button {
    padding: 0 0.5rem;
  }
  .tab-container > nav > button svg {
    display: none;
  }
}

@media (min-width: 420px) {
  .tab-container .tab-content div[class^='language-'] {
    border-radius: 6px 0 6px 6px;
  }
}

.tab-container .tab-content [class^='language'] {
  margin-top: 0;
  border-radius: 6px 0 6px 6px;
}
</style>
