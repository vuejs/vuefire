import type { User } from 'firebase/auth'
import type { _Nullable } from '../shared'

export function assertTenantId(tenantId: string) {
  // Match the Admin SDK's path segment rules and avoid inherited keys in its tenant cache.
  if (
    typeof tenantId !== 'string' ||
    !/^[a-zA-Z0-9_.~-]+$/.test(tenantId) ||
    tenantId.endsWith('.') ||
    tenantId in Object.prototype
  ) {
    throw new TypeError('[VueFire] Invalid Auth tenantId.')
  }
}

// Setting auth.tenantId only affects future sign-ins, not a persisted user.
export function userForTenant(user: _Nullable<User>, tenantId?: string) {
  return tenantId !== undefined && user && user.tenantId !== tenantId
    ? null
    : user
}
