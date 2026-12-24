<script setup>
import {
  GoogleAuthProvider,
  signInAnonymously,
  signInWithRedirect,
  signOut,
} from 'firebase/auth'

defineOptions({ name: 'SessionLogin' })
definePageMeta({ alias: '/account' })

const auth = useFirebaseAuth()
const user = useCurrentUser()
const ready = ref(false)
const error = ref('')
const restoredTenant = ref('')
async function login() {
  error.value = ''
  try {
    await signInAnonymously(auth)
  } catch (err) {
    error.value = err.code
  }
}
async function logout() {
  error.value = ''
  try {
    await signOut(auth)
  } catch (err) {
    error.value = err.code
  }
}
function redirect() {
  return signInWithRedirect(auth, new GoogleAuthProvider())
}
onMounted(async () => {
  await auth.authStateReady()
  restoredTenant.value = auth.currentUser?.tenantId
  ready.value = true
})
</script>

<template>
  <div data-uid>{{ user?.uid ?? 'anon' }}</div>
  <div data-tenant>{{ user?.tenantId }}</div>
  <div data-restored>{{ restoredTenant }}</div>
  <button v-if="ready" @click="login">Sign in</button>
  <button v-if="ready" @click="logout">Sign out</button>
  <button v-if="ready" @click="redirect">Redirect</button>
  <div v-if="error" data-error>{{ error }}</div>
</template>
