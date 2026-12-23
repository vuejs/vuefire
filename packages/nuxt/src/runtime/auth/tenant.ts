// Keep in sync with Core's tenant check. Nitro can receive runtime overrides
// after module setup and must validate them before calling the Admin SDK.
export function assertTenantId(tenantId: string) {
  if (
    typeof tenantId !== 'string' ||
    !/^[\w.~-]+$/.test(tenantId) ||
    tenantId.endsWith('.') ||
    tenantId in Object.prototype
  ) {
    throw new TypeError('[nuxt-vuefire] Invalid auth.tenantId.')
  }
}
