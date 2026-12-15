<script setup>
import { Bytes, Timestamp } from 'firebase/firestore'
import { signInAnonymously, signOut } from 'firebase/auth'
import { useSSRInitialState } from 'vuefire'

const firebaseApp = useFirebaseApp()
const projectId = firebaseApp.options.projectId
const user = useCurrentUser()
const auth = useFirebaseAuth()
const ready = ref(false)
onMounted(() => {
  ready.value = auth?.emulatorConfig?.host === '127.0.0.1'
})
const route = useRoute()

if (import.meta.server && typeof route.query.leak === 'string') {
  useSSRInitialState(undefined, firebaseApp).f.secret = route.query.leak
}

useState('binary', () => Bytes.fromBase64String('AQID'))
const timestamp = useState('timestamp', () => Timestamp.fromMillis(1234))
</script>

<template>
  <div>{{ projectId }}</div>
  <div data-uid>{{ user?.uid ?? 'anon' }}</div>
  <div v-if="ready" data-timestamp>{{ timestamp.toMillis() }}</div>
  <button v-if="ready" @click="signInAnonymously(auth)">Sign in</button>
  <button v-if="ready" @click="signOut(auth)">Sign out</button>
</template>
