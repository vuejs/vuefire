import {
  getCurrentUser as _getCurrentUser,
  useCurrentUser as _useCurrentUser,
} from 'vuefire'
import { useNuxtApp } from '#imports'

/**
 * @inheritDoc {getCurrentUser}
 */
export const getCurrentUser = (name?: string) => {
  const nuxtApp = useNuxtApp()
  // Pass the per-request Vue app so SSR auth state is isolated across requests
  return name
    ? _getCurrentUser(name)
    : _getCurrentUser(undefined, nuxtApp.vueApp)
}

/**
 * @inheritDoc {useCurrentUser}
 */
export const useCurrentUser = (name?: string) => {
  const nuxtApp = useNuxtApp()
  return name
    ? _useCurrentUser(name)
    : _useCurrentUser(undefined, nuxtApp.vueApp)
}
