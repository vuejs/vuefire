import { ensureAdminApp } from 'vuefire/server'

// Keep the SDK's project resolution (including credentials and cloud defaults)
// identical for the session endpoint, SSR and the application's Admin app.
export function sessionAdminApp(
  projectId: string | undefined,
  options: Parameters<typeof ensureAdminApp>[0]
) {
  function checkProject(adminProject?: string) {
    if (projectId && adminProject && projectId !== adminProject) {
      throw new Error(
        '[nuxt-vuefire] Auth sessions require matching Firebase projects.'
      )
    }
  }
  checkProject(options?.projectId)
  const admin = ensureAdminApp(options)
  checkProject(admin.options.projectId)
  return admin
}
