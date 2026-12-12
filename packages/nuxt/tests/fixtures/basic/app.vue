<script setup>
const projectId = useFirebaseApp().options.projectId
</script>

<template>
  <div>{{ projectId }}</div>
</template>
