// Check at setup and again after Nitro applies runtime overrides.
export function assertSessionProject(
  projectId: string | undefined,
  adminProjectId: string | undefined
) {
  if (projectId && adminProjectId && projectId !== adminProjectId) {
    throw new Error(
      '[nuxt-vuefire] Auth sessions require matching Firebase projects.'
    )
  }
}
