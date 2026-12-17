<script setup>
const auth = useFirebaseAuth()
const doc = useState('doc')
if (import.meta.server) {
  doc.value = Object.defineProperty({ name: 'demo' }, 'id', {
    value: 'from-server',
  })
}
const ready = ref(false)
onMounted(() => {
  ready.value = !!auth && !Object.keys(doc.value).includes('id')
})
</script>

<template>
  <div v-if="ready" data-document-id>{{ doc.id }}</div>
</template>
