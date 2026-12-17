<script setup>
defineOptions({ name: 'LoginPage' })

const status = useState('auth-status')
</script>

<template>
  <div data-auth-status>{{ status }}</div>
</template>
