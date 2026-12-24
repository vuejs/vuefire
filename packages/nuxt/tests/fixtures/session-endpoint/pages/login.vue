<script setup>
import { signInAnonymously, signOut } from 'firebase/auth'

defineOptions({ name: 'SessionLogin' })

const auth = useFirebaseAuth()
const user = useCurrentUser()
const ready = ref(false)
const error = ref('')
async function logout() {
  error.value = ''
  try {
    await signOut(auth)
  } catch (err) {
    error.value = err.code
  }
}
onMounted(() => {
  ready.value = true
})
</script>

<template>
  <div data-uid>{{ user?.uid ?? 'anon' }}</div>
  <div data-tenant>{{ user?.tenantId }}</div>
  <button v-if="ready" @click="signInAnonymously(auth)">Sign in</button>
  <button v-if="ready" @click="logout">Sign out</button>
  <div v-if="error" data-error>{{ error }}</div>
</template>
