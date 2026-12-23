import { ensureAdminApp } from 'vuefire/server'
import { assertSessionProject } from './project'

// The Admin SDK reuses apps by name. A tenant ID is unique only within its
// project, so the endpoint and SSR must select the same project first.
export function sessionAdminApp(
  projectId: string | undefined,
  options: Parameters<typeof ensureAdminApp>[0]
) {
  assertSessionProject(projectId, options?.projectId)
  projectId ||= options?.projectId
  return ensureAdminApp(
    projectId ? { ...options, projectId } : options,
    projectId ? `session-verification:${projectId}` : 'session-verification'
  )
}
