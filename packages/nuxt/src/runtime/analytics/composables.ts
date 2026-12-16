import { getAnalytics } from 'firebase/analytics'
import { useFirebaseApp } from '../app/composables'

/**
 * Retrieves the Firebase Analytics instance on the client and returns `null` on the server.
 */
export function useAnalytics() {
  return import.meta.client ? getAnalytics(useFirebaseApp()) : null
}
