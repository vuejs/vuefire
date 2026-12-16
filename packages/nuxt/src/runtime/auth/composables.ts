import {
  getCurrentUser as _getCurrentUser,
  useCurrentUser as _useCurrentUser,
} from 'vuefire'
import { useNuxtApp } from '#imports'

/**
 * Waits for the current Nuxt app's initial auth state and returns the user or `null`.
 */
export const getCurrentUser = (name?: string) => {
  const nuxtApp = useNuxtApp()
  // Pass the per-request Vue app so SSR auth state is isolated across requests
  return _getCurrentUser(name, nuxtApp.vueApp)
}

/**
 * Returns the reactive user for the current Nuxt app.
 */
export const useCurrentUser = (name?: string) => {
  const nuxtApp = useNuxtApp()
  return _useCurrentUser(name, nuxtApp.vueApp)
}
