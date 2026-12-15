// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { UserRecord } from 'firebase-admin/auth'
import { createServerUser } from '../../src/server/auth'
import { isFirebaseError } from '../../src/server/utils'

function userRecord(data: Partial<UserRecord>) {
  return { toJSON: () => ({ uid: 'uid-1', ...data }) } as UserRecord
}

describe('createServerUser', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('returns null without a user record', () => {
    expect(createServerUser(null)).toBeNull()
    expect(createServerUser(undefined)).toBeNull()
  })

  it('normalizes missing profile fields to null', () => {
    const user = createServerUser(userRecord({ emailVerified: true }))!
    expect(user).toMatchObject({
      uid: 'uid-1',
      emailVerified: true,
      tenantId: null,
      displayName: null,
      photoURL: null,
      email: null,
      phoneNumber: null,
    })
  })

  it('keeps the profile fields of the record', () => {
    const user = createServerUser(
      userRecord({
        tenantId: 'tenant',
        displayName: 'Ada',
        photoURL: 'https://example.com/ada.png',
        email: 'ada@example.com',
        phoneNumber: '+41000000000',
      })
    )!
    expect(user).toMatchObject({
      tenantId: 'tenant',
      displayName: 'Ada',
      photoURL: 'https://example.com/ada.png',
      email: 'ada@example.com',
      phoneNumber: '+41000000000',
    })
  })

  it.each([
    'delete',
    'getIdToken',
    'getIdTokenResult',
    'reload',
    'toJSON',
  ] as const)('throws when User.%s() is called on the server', (name) => {
    const user = createServerUser(userRecord({}))!
    expect(() => user[name]()).toThrow(
      `The function User.${name}() is not available on the server.`
    )
  })

  it.each([
    ['isAnonymous', false],
    ['refreshToken', ''],
    ['providerId', ''],
  ] as const)('warns for User.%s and returns %j', (name, fallback) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const user = createServerUser(userRecord({}))!
    expect(user[name]).toBe(fallback)
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.calls[0][0]).toContain(`User.${name}`)
  })
})

describe('isFirebaseError', () => {
  it.each([
    [{ code: 'auth/user-not-found' }, true],
    [new Error('plain'), false],
    [null, false],
    [undefined, false],
  ])('detects %j', (error, expected) => {
    expect(isFirebaseError(error)).toBe(expected)
  })
})
