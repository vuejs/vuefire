import { deleteApp, initializeApp } from 'firebase/app'
import { initializeAppCheck } from 'firebase/app-check'
import { doc, getFirestore } from 'firebase/firestore'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { createSSRApp } from 'vue'
import { walkGet, walkSet } from '../src/shared'
import { extractRefs, firestoreDefaultConverter } from '../src/firestore/utils'
import { firestoreOptionsDefaults } from '../src/firestore/bind'
import { getInitialValue, getInitialValueTarget } from '../src/ssr/initialState'
import { decodeSessionCookie, VueFireAuthServer } from '../src/server/auth'
import { getCurrentUser, useCurrentUser } from '../src/auth/user'
import { VueFire } from '../src'
import { VueFireAppCheckServer } from '../src/server/app-check'

const { verifySessionCookie, createToken, capturedProvider } = vi.hoisted(
  () => ({
    verifySessionCookie: vi.fn(async () => ({ uid: 'u1' })),
    createToken: vi.fn(async () => ({
      token: 'app-check-tok',
      ttlMillis: 5000,
    })),
    capturedProvider: {
      current: null as null | {
        getToken: () => Promise<{ token: string; expireTimeMillis: number }>
      },
    },
  })
)

vi.mock('firebase-admin/auth', () => ({
  getAuth: () => ({ verifySessionCookie }),
}))

vi.mock('firebase-admin/app-check', () => ({
  getAppCheck: () => ({ createToken }),
}))

vi.mock('firebase/app-check', () => ({
  CustomProvider: class {
    getToken: () => Promise<{ token: string; expireTimeMillis: number }>
    constructor(opts: {
      getToken: () => Promise<{ token: string; expireTimeMillis: number }>
    }) {
      this.getToken = opts.getToken
      capturedProvider.current = opts
    }
  },
  initializeAppCheck: vi.fn((_app, opts) => ({ opts })),
}))

describe('security hardening', () => {
  const fbApp = initializeApp(
    { projectId: 'demo-vuefire', appId: '1:123:web:hardening' },
    'security-hardening'
  )
  const db = getFirestore(fbApp)
  afterAll(() => deleteApp(fbApp))

  it('blocks prototype pollution in walkSet, walkGet, and extractRefs', () => {
    const obj: Record<string, any> = { safe: { value: 1 } }
    walkSet(obj, '__proto__.polluted', 'yes')
    walkSet(obj, 'constructor.prototype.polluted', 'yes')
    walkSet(obj, 'safe.prototype.polluted', 'yes')

    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
    expect(walkGet(obj, '__proto__')).toBeUndefined()
    expect(walkGet(obj, 'constructor.prototype')).toBeUndefined()
    expect(walkGet(obj, 'safe.toString')).toBeUndefined()
    expect(walkGet(obj, 'safe.value')).toBe(1)

    const malicious: Record<string, unknown> = JSON.parse(
      '{"__proto__":{"polluted":"yes"},"nested":{"__proto__":{"polluted":"yes"}},"safe":"ok"}'
    )
    const [data, refs] = extractRefs(
      malicious,
      {},
      {
        maxRefDepth: 2,
        converter: firestoreDefaultConverter,
        reset: true,
        wait: false,
        once: false,
        snapshotOptions: {},
      }
    )

    expect(data).toEqual({ nested: {}, safe: 'ok' })
    expect(data.polluted).toBeUndefined()
    expect(data.nested.polluted).toBeUndefined()
    expect(refs).toEqual({})
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
  })

  it('only traverses document fields owned by the object', () => {
    const inherited = { prototype: { label: 'original' } }
    const data = Object.create(inherited)
    expect(walkGet(data, 'prototype.label')).toBeUndefined()
    walkSet(data, 'prototype.label', 'changed')
    expect(inherited.prototype.label).toBe('original')
    expect(walkGet(JSON.parse('{"__proto__":{}}'), '__proto__')).toBeUndefined()
  })

  it('keeps document fields named constructor and prototype', () => {
    const ref = doc(db, 'teams/1')
    const [data, refs] = extractRefs(
      { constructor: ref, car: { constructor: 'a', prototype: 'b' } },
      {},
      firestoreOptionsDefaults
    )
    expect(data).toEqual({
      constructor: ref.path,
      car: { constructor: 'a', prototype: 'b' },
    })
    expect(Object.keys(refs)).toEqual(['constructor'])

    const target = { value: data }
    walkSet(target, 'value.constructor', { name: 'team' })
    walkSet(target, 'value.constructor.name', 'renamed')
    expect(walkGet(target, 'value.constructor')).toEqual({ name: 'renamed' })
  })

  it('ignores prototype keys in SSR initial state lookup and target registration', () => {
    const ref = doc(db, 'items/1')
    expect(getInitialValue(ref, 'toString', 'fallback', fbApp)).toBe('fallback')
    expect(getInitialValue(ref, '__proto__', 'fallback', fbApp)).toBe(
      'fallback'
    )
    expect(getInitialValueTarget(ref, '__proto__', fbApp)).toBeUndefined()
    expect(getInitialValue(ref, 'constructor', 'fallback', fbApp)).toBe(
      'fallback'
    )
  })

  it('checks existing sessions by default and supports an explicit opt-out', async () => {
    verifySessionCookie.mockClear()
    await decodeSessionCookie('cookie-1', {} as any)
    expect(verifySessionCookie).toHaveBeenLastCalledWith('cookie-1', true)

    await decodeSessionCookie('cookie-2', {} as any, false)
    expect(verifySessionCookie).toHaveBeenLastCalledWith('cookie-2', false)
  })

  it('initializes one server provider across requests sharing a Firebase app', async () => {
    const app = initializeApp({ appId: 'demo-app' }, 'shared-app-check')
    try {
      const calls = vi.mocked(initializeAppCheck).mock.calls.length
      VueFireAppCheckServer(createSSRApp({}), {} as any, app)
      VueFireAppCheckServer(createSSRApp({}), {} as any, app)
      expect(initializeAppCheck).toHaveBeenCalledTimes(calls + 1)
      expect(initializeAppCheck).toHaveBeenLastCalledWith(
        app,
        expect.objectContaining({ isTokenAutoRefreshEnabled: false })
      )
    } finally {
      await deleteApp(app)
    }
  })

  it('computes epoch expireTimeMillis in VueFireAppCheckServer and refreshes after expiry without setTimeout', async () => {
    const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout')
    const vueApp = createSSRApp({ render: () => null })
    const before = Date.now()
    VueFireAppCheckServer(vueApp, {} as any, fbApp, { ttlMillis: 5000 })

    expect(capturedProvider.current).not.toBeNull()
    const first = await capturedProvider.current!.getToken()
    expect(first.token).toBe('app-check-tok')
    expect(first.expireTimeMillis).toBeGreaterThanOrEqual(before + 5000)
    expect(setTimeoutSpy).not.toHaveBeenCalledWith(expect.any(Function), 5000)

    // Cached while not expired
    createToken.mockClear()
    const cached = await capturedProvider.current!.getToken()
    expect(cached).toBe(first)
    expect(createToken).not.toHaveBeenCalled()

    // Refreshes once expired
    first.expireTimeMillis = Date.now() - 1
    createToken.mockResolvedValueOnce({
      token: 'app-check-tok-2',
      ttlMillis: 5000,
    })
    const refreshed = await capturedProvider.current!.getToken()
    expect(refreshed.token).toBe('app-check-tok-2')
    expect(createToken).toHaveBeenCalledTimes(1)
    setTimeoutSpy.mockRestore()
  })

  it('sanitizes Admin App Check token creation failures', async () => {
    const app = initializeApp({ appId: 'demo-app' }, 'failed-app-check')
    try {
      VueFireAppCheckServer(createSSRApp({}), {} as any, app)
      createToken.mockRejectedValueOnce(new Error('private-test-value'))
      await expect(capturedProvider.current!.getToken()).rejects.toThrow(
        new Error('[VueFire] Failed to create a server App Check token.')
      )
    } finally {
      await deleteApp(app)
    }
  })

  it('isolates SSR auth state per Vue app even when explicit firebase app name is passed', async () => {
    const appA = createSSRApp({ render: () => null })
    const appB = createSSRApp({ render: () => null })
    appA.use(VueFire, { firebaseApp: fbApp })
    appB.use(VueFire, { firebaseApp: fbApp })

    const userA = { uid: 'user-a' } as any
    VueFireAuthServer(fbApp, appA, userA)
    VueFireAuthServer(fbApp, appB, null)

    expect(useCurrentUser(fbApp.name, appA).value?.uid).toBe('user-a')
    expect(useCurrentUser(fbApp.name, appB).value).toBeNull()
    await expect(getCurrentUser(fbApp.name, appA)).resolves.toEqual(userA)
    await expect(getCurrentUser(fbApp.name, appB)).resolves.toBeNull()
  })
})
