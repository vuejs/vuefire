import { ensureAdminApp } from 'vuefire/server'

// The Admin SDK reuses apps by name. A tenant ID is unique only within its
// project, so the endpoint and SSR must select the same project first.
export function sessionAdminApp(
  projectId: string | undefined,
  options: Parameters<typeof ensureAdminApp>[0]
) {
  // Resolve FIREBASE_CONFIG through the same Admin app used by the SSR plugin.
  // Passing the web project first would override the platform default.
  const configured = options?.projectId
  projectId ||= configured
  const conflicts = (id?: string) => projectId && id && projectId !== id
  if (
    conflicts(configured) ||
    conflicts(ensureAdminApp(options).options.projectId)
  ) {
    throw new Error(
      '[nuxt-vuefire] Auth sessions require matching Firebase projects.'
    )
  }
  return ensureAdminApp(
    projectId ? { ...options, projectId } : options,
    projectId ? `session-verification:${projectId}` : 'session-verification'
  )
}
