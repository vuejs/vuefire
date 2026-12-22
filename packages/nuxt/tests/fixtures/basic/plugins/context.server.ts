import { defineNuxtPlugin, useRequestURL, useResponseHeader } from '#imports'
import { useFirestore, useSSRInitialState } from 'vuefire'
import { getFirestore } from 'firebase/firestore'

export default defineNuxtPlugin(async (nuxtApp) => {
  if (!useRequestURL().searchParams.has('context')) return
  const result = useResponseHeader('x-plugin-context')
  const app = nuxtApp.$firebaseApp
  await Promise.resolve()
  result.value =
    useFirestore() === getFirestore(app, 'archive') &&
    useSSRInitialState(undefined, app) === nuxtApp.payload.vuefire
      ? 'matched'
      : 'wrong app'
})
