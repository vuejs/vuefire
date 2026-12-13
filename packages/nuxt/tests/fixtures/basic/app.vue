<script setup>
import { Bytes } from 'firebase/firestore'
import { useSSRInitialState } from 'vuefire'

const firebaseApp = useFirebaseApp()
const projectId = firebaseApp.options.projectId
const user = useCurrentUser()
const route = useRoute()

if (import.meta.server && typeof route.query.leak === 'string') {
  useSSRInitialState(undefined, firebaseApp).f.secret = route.query.leak
}

useState('binary', () => Bytes.fromBase64String('AQID'))
</script>

<template>
  <div>{{ projectId }}</div>
  <div data-uid>{{ user?.uid ?? 'anon' }}</div>
</template>
