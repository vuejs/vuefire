import { ensureAdminApp } from 'vuefire/server'

// The Admin SDK reuses apps by name. A tenant ID is unique only within its
// project, so the endpoint and SSR must select the same project first.
export function sessionAdminApp(
  projectId: string | undefined,
  options: Parameters<typeof ensureAdminApp>[0]
) {
  // Compare effective projects after Nuxt applies deployment overrides.
  if (projectId && options?.projectId && projectId !== options.projectId) {
    throw new Error(
      '[nuxt-vuefire] Auth sessions require matching Firebase projects.'
    )
  }
  projectId ||= options?.projectId
  return ensureAdminApp(
    projectId ? { ...options, projectId } : options,
    projectId ? `session-verification:${projectId}` : 'session-verification'
  )
}
