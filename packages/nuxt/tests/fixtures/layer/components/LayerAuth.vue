<script setup>
import { _VueFireAuthKey, useFirebaseAuth as explicitAuth } from 'vuefire'

const { $firebaseAuth } = useNuxtApp()
// The plugin provides Auth on both sides, but the public composable returns null during SSR.
const injected = inject(_VueFireAuthKey)
const expected = import.meta.server ? null : $firebaseAuth
const direct = explicitAuth()
const auto = useFirebaseAuth()
const shared =
  $firebaseAuth &&
  injected === $firebaseAuth &&
  direct === expected &&
  auto === expected
    ? 'shared'
    : 'missing'
// Computed once during SSR; the payload keeps hydration identical.
const server = useState('layer-auth-server', () => shared)
const result = ref('')
onMounted(() => {
  result.value = shared
})
</script>

<template>
  <div data-layer-auth-server>{{ server }}</div>
  <div v-if="result" data-layer-auth>{{ result }}</div>
</template>
