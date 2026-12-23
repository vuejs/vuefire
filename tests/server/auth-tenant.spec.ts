// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest'
import { getAuth } from 'firebase-admin/auth'
import { decodeSessionCookie } from '../../src/server/auth'
import { logger } from '../../src/server/logging'

const { verifyProject, verifyTenant, authForTenant } = vi.hoisted(() => {
  const verifyTenant = vi.fn()
  return {
    verifyTenant,
    verifyProject: vi.fn(),
    authForTenant: vi.fn(() => ({ verifySessionCookie: verifyTenant })),
  }
})

vi.mock('firebase-admin/auth', () => ({
  getAuth: vi.fn(() => ({
    verifySessionCookie: verifyProject,
    tenantManager: () => ({ authForTenant }),
  })),
}))

const admin = { name: 'server', options: {} }
const projectUser = { uid: 'same', firebase: {} }
const tenantUser = { uid: 'same', firebase: { tenant: 'tenant-a' } }

afterEach(() => {
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

it.each([undefined, false])(
  'verifies the cookie with tenant Auth when checkRevoked is %s',
  async (checkRevoked) => {
    verifyTenant.mockResolvedValueOnce(tenantUser)
    await expect(
      decodeSessionCookie('cookie', admin, checkRevoked, 'tenant-a')
    ).resolves.toBe(tenantUser)
    expect(getAuth).toHaveBeenCalledWith(admin)
    expect(authForTenant).toHaveBeenCalledWith('tenant-a')
    expect(verifyTenant).toHaveBeenCalledWith('cookie', checkRevoked ?? true)
    expect(verifyProject).not.toHaveBeenCalled()
  }
)

it('keeps project sessions separate from tenant sessions with the same UID', async () => {
  verifyProject
    .mockResolvedValueOnce(projectUser)
    .mockResolvedValueOnce(tenantUser)
  await expect(decodeSessionCookie('project', admin)).resolves.toBe(projectUser)
  await expect(decodeSessionCookie('tenant', admin, false)).resolves.toBeNull()
  expect(authForTenant).not.toHaveBeenCalled()
})

it.each([projectUser, tenantUser])(
  'rejects claims outside the configured tenant even without revocation checks (%#)',
  async (claims) => {
    verifyTenant.mockResolvedValueOnce(claims)
    await expect(
      decodeSessionCookie('cookie', admin, false, 'tenant-b')
    ).resolves.toBeNull()
    expect(authForTenant).toHaveBeenCalledWith('tenant-b')
    expect(verifyProject).not.toHaveBeenCalled()
  }
)

it('does not retry with project Auth or log the failed cookie', async () => {
  const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {})
  verifyTenant.mockRejectedValueOnce(new Error('Invalid secret-cookie'))
  await expect(
    decodeSessionCookie('secret-cookie', admin, true, 'tenant-a')
  ).resolves.toBeNull()
  expect(verifyProject).not.toHaveBeenCalled()
  expect(warn).toHaveBeenCalledExactlyOnceWith(
    'Session verification failed. Rendering without a user.'
  )
})

it('skips Auth when the cookie is absent', async () => {
  await expect(
    decodeSessionCookie(undefined, admin, true, 'tenant-a')
  ).resolves.toBeNull()
  expect(getAuth).not.toHaveBeenCalled()
})

it.each(['', ' ', 'a/b', '__proto__', 'constructor'])(
  'rejects invalid tenant %j before selecting Auth',
  async (tenantId) => {
    await expect(
      decodeSessionCookie('cookie', admin, true, tenantId)
    ).rejects.toThrow(TypeError)
    expect(getAuth).not.toHaveBeenCalled()
  }
)
