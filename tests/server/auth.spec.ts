// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSSRApp } from 'vue'
import { deleteApp, initializeApp } from 'firebase/app'
import { getAuth, initializeAuth } from 'firebase/auth'
import type { UserRecord } from 'firebase-admin/auth'
import { VueFire, VueFireAuth, useSSRInitialState } from '../../src'
import { _VueFireAuthInit } from '../../src/auth'
import { _stopGlobalScope } from '../../src/globals'
import { createServerUser } from '../../src/server/auth'
import { isFirebaseError } from '../../src/server/utils'

it('allows a new SSR app to reuse Auth after a later module throws', async () => {
  const firebaseApp = initializeApp({ apiKey: 'demo-key' }, 'failed-ssr-auth')
  const failed = createSSRApp({})
  const replacement = createSSRApp({})
  const fail = () => {
    throw new Error('module failed')
  }
  try {
    expect(() =>
      failed.use(VueFire, {
        firebaseApp,
        modules: [VueFireAuth({ tenantId: 'tenant-a' }), fail],
      })
    ).toThrow('module failed')
    replacement.use(VueFire, { firebaseApp, modules: [VueFireAuth()] })
    expect(getAuth(firebaseApp).tenantId).toBeNull()
    expect(useSSRInitialState(undefined, firebaseApp)).toBe(
      useSSRInitialState(undefined, firebaseApp, replacement)
    )
  } finally {
    _stopGlobalScope(failed)
    _stopGlobalScope(replacement)
    await deleteApp(firebaseApp)
  }
})

it('protects shared Auth until the last SSR request releases it', async () => {
  const firebaseApp = initializeApp({ apiKey: 'demo-key' }, 'shared-ssr-auth')
  const auth = initializeAuth(firebaseApp)
  const first = createSSRApp({})
  const second = createSSRApp({})
  const tenant = createSSRApp({})
  const nextRequest = createSSRApp({})
  const bindTenant = () =>
    _VueFireAuthInit(firebaseApp, tenant, null, undefined, auth, 'tenant-a')

  try {
    _VueFireAuthInit(firebaseApp, first, null, undefined, auth)
    _VueFireAuthInit(firebaseApp, second, null, undefined, auth)
    expect(bindTenant).toThrow(/separate Firebase app/)
    _stopGlobalScope(first)
    expect(bindTenant).toThrow(/separate Firebase app/)
    expect(auth.tenantId).toBeNull()

    _stopGlobalScope(second)
    bindTenant()
    expect(auth.tenantId).toBe('tenant-a')
    _stopGlobalScope(tenant)
    _VueFireAuthInit(firebaseApp, nextRequest, null, undefined, auth)
    expect(auth.tenantId).toBeNull()
  } finally {
    _stopGlobalScope(first)
    _stopGlobalScope(second)
    _stopGlobalScope(tenant)
    _stopGlobalScope(nextRequest)
    await deleteApp(firebaseApp)
  }
})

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
