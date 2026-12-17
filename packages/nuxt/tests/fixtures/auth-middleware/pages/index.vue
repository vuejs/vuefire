<script setup>
defineOptions({ name: 'IndexPage' })

const ready = ref(false)
onMounted(() => {
  ready.value = true
})
</script>

<template>
  <div>
    <NuxtLink v-if="ready" to="/login" no-prefetch>Login</NuxtLink>
  </div>
</template>
