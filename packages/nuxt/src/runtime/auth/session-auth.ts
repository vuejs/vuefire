import type { App } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'

export function getSessionAuth(app: App, tenantId?: string) {
  const auth = getAuth(app)
  return tenantId === undefined
    ? auth
    : auth.tenantManager().authForTenant(tenantId)
}
