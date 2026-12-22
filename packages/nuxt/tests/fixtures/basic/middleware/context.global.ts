import {
  defineNuxtRouteMiddleware,
  getCurrentUser,
  useFirebaseApp,
  useFirestore,
  useResponseHeader,
} from '#imports'
import { useFirestore as directFirestore } from 'vuefire'
import { getFirestore } from 'firebase/firestore'

export default defineNuxtRouteMiddleware(async (to) => {
  if (import.meta.client || !to.query.context) return
  const app = useFirebaseApp()
  const result = useResponseHeader('x-middleware-context')
  await getCurrentUser()
  const archive = getFirestore(app, 'archive')
  result.value =
    useFirestore() === archive && directFirestore() === archive
      ? 'matched'
      : 'wrong app'
})
