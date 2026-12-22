<script setup>
import { Bytes, Timestamp, doc } from 'firebase/firestore'
import {
  getRedirectResult,
  reload,
  signInAnonymously,
  signOut,
} from 'firebase/auth'
import { useFirestore as directFirestore, useSSRInitialState } from 'vuefire'

const firebaseApp = useFirebaseApp()
const projectId = firebaseApp.options.projectId
const databases = [
  useFirestore(),
  directFirestore(),
  useFirestore({ databaseId: 'reports' }),
  useFirestore({ databaseId: '(default)' }),
]
  .map((db) => {
    const { databaseId, settings } = db.toJSON()
    if (settings.host !== '127.0.0.1:8080' || settings.ssl) {
      throw new Error('Expected a local Firestore emulator connection')
    }
    return databaseId.database
  })
  .join(',')
const user = useCurrentUser()
const auth = useFirebaseAuth()
const ready = ref(false)
const redirectChecked = ref(false)
const attempt = ref('')
const loggedOut = ref(false)
async function logout() {
  await signOut(auth)
  loggedOut.value = true
}
async function trySignIn() {
  try {
    await signInAnonymously(auth)
    attempt.value = 'signed in'
  } catch (error) {
    attempt.value = error.code
  }
}
onMounted(async () => {
  ready.value = auth?.emulatorConfig?.host === '127.0.0.1'
  if (ready.value) {
    redirectChecked.value = (await getRedirectResult(auth)) === null
  }
})
const route = useRoute()

if (import.meta.server && route.query.reload) {
  const { $firebaseAuth } = useNuxtApp()
  const current = await getCurrentUser()
  await reload(current)
  if ($firebaseAuth.currentUser.isAnonymous) {
    throw new Error('Reload changed the shared custom-token user')
  }
}

if (import.meta.server && typeof route.query.leak === 'string') {
  useSSRInitialState(undefined, firebaseApp).f.secret = route.query.leak
}

if (import.meta.server && typeof route.query.filter === 'string') {
  const nuxtApp = useNuxtApp()
  const state = useSSRInitialState(undefined, firebaseApp)
  const db = route.query.primary
    ? useFirestore({ databaseId: '(default)' })
    : useFirestore()
  useDocument(doc(db, '__tests', route.query.filter), {
    ssrKey: 'profile',
  })
  nuxtApp.hook('app:rendered', () => {
    const current = route.query.replace
      ? useSSRInitialState({ ...state }, firebaseApp, nuxtApp.vueApp)
      : state
    if (route.query.replace) nuxtApp.payload.vuefire = current
    if (!current.f.profile) throw new Error('Missing profile in the SSR cache')
    if (route.query.clear) Reflect.deleteProperty(current, 'f')
    else delete current.f.profile
  })
}

useState('binary', () => Bytes.fromBase64String('AQID'))
const timestamp = useState('timestamp', () => Timestamp.fromMillis(1234))
</script>

<template>
  <div>{{ projectId }}</div>
  <div data-databases>{{ ready ? 'client' : 'server' }}:{{ databases }}</div>
  <LayerAuth />
  <div data-uid>{{ user?.uid ?? 'anon' }}</div>
  <div data-anonymous>{{ user?.isAnonymous ?? 'signed out' }}</div>
  <div v-if="ready" data-timestamp>{{ timestamp.toMillis() }}</div>
  <div v-if="redirectChecked" data-no-redirect />
  <button v-if="ready" @click="signInAnonymously(auth)">Sign in</button>
  <button v-if="ready" @click="logout">Sign out</button>
  <div v-if="loggedOut" data-logged-out />
  <button v-if="ready" @click="trySignIn">Start attempt</button>
  <div data-attempt>{{ attempt }}</div>
</template>
