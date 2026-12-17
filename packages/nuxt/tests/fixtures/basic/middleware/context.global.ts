import {
  defineNuxtRouteMiddleware,
  getCurrentUser,
  useFirebaseApp,
  useFirestore,
  useResponseHeader,
} from '#imports'
import { useFirestore as directFirestore } from 'vuefire'

export default defineNuxtRouteMiddleware(async (to) => {
  if (import.meta.client || !to.query.context) return
  const app = useFirebaseApp()
  const result = useResponseHeader('x-middleware-context')
  await getCurrentUser()
  result.value =
    useFirestore().app === app && directFirestore().app === app
      ? 'matched'
      : 'wrong app'
})
