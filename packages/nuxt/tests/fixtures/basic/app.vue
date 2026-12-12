<script setup>
import { Bytes } from 'firebase/firestore'

const projectId = useFirebaseApp().options.projectId
useState('binary', () => Bytes.fromBase64String('AQID'))
</script>

<template>
  <div>{{ projectId }}</div>
</template>
