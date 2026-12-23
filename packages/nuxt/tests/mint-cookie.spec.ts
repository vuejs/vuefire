import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { NuxtApp } from '#app'
import {
  beforeAuthStateChanged,
  onIdTokenChanged,
  type User,
} from 'firebase/auth'
import { logger } from '../src/runtime/logging'

vi.mock('../src/runtime/logging', () => ({ logger: { warn: vi.fn() } }))
vi.mock('firebase/auth', () => ({
  onIdTokenChanged: vi.fn(),
  beforeAuthStateChanged: vi.fn(),
}))

const post = vi.fn()
const flush = () => new Promise((resolve) => setTimeout(resolve))
const tokens = () => post.mock.calls.map(([, { body }]) => body.token)
const user = (uid: string, getIdToken = async () => uid + '-token') =>
  ({ uid, getIdToken }) as unknown as User

let mintCookie: (user: User | null) => Promise<void>
let refresh: (user: User | null) => void | Promise<void>
const auth = { currentUser: null as User | null }
const app = (baseURL: string, tenantId?: string) =>
  ({
    $firebaseAuth: auth,
    $config: { app: { baseURL }, public: { vuefire: { auth: { tenantId } } } },
  }) as unknown as NuxtApp

beforeEach(async () => {
  vi.resetModules()
  auth.currentUser = null
  vi.mocked(logger.warn).mockClear()
  post.mockReset().mockImplementation(async (_url, { body }) => ({
    status: body.token ? 201 : 204,
  }))
  vi.stubGlobal('$fetch', { raw: post })
  const { setupMintCookie } = await import(
    '../src/runtime/auth/plugin-mint-cookie.client'
  )
  setupMintCookie(app('/'), '/api/__session')
  mintCookie = vi.mocked(beforeAuthStateChanged).mock
    .lastCall![1] as typeof mintCookie
  refresh = vi.mocked(onIdTokenChanged).mock.lastCall![1] as typeof refresh
})
afterEach(() => vi.unstubAllGlobals())

it.each([
  ['tenant-a', 'tenant-b'],
  ['tenant-a', null],
  [undefined, 'tenant-b'],
])(
  'leaves the shared cookie untouched for a restored foreign user (%s, %s)',
  async (tenantId, other) => {
    const { setupMintCookie } = await import(
      '../src/runtime/auth/plugin-mint-cookie.client'
    )
    setupMintCookie(app('/', tenantId ?? undefined), '/api/__session')
    const prepare = vi.mocked(beforeAuthStateChanged).mock
      .lastCall![1] as typeof mintCookie
    const changed = vi.mocked(onIdTokenChanged).mock
      .lastCall![1] as typeof refresh
    const getIdToken = vi.fn(async () => 'foreign-token')
    const foreign = Object.assign(user('same', getIdToken), { tenantId: other })
    await expect(prepare(foreign)).rejects.toThrow('Unexpected Auth tenant')
    expect(post).not.toHaveBeenCalled()
    auth.currentUser = foreign
    await changed(foreign)
    expect(post).not.toHaveBeenCalled()
    expect(getIdToken).not.toHaveBeenCalled()
    expect(auth.currentUser).toBe(foreign)

    auth.currentUser = Object.assign(user('same'), {
      tenantId: tenantId ?? null,
    })
    await changed(auth.currentUser)
    expect(tokens()).toEqual(['same-token'])
    auth.currentUser = null
    await changed(null)
    expect(tokens()).toEqual(['same-token', undefined])
  }
)

it.each([
  ['/', '/mint', '/mint'],
  ['/store/', '/store-session', '/store/store-session'],
  ['/store', '/store/mint', '/store/store/mint'],
  ['/api/', '/api/__session', '/api/api/__session'],
])('posts within base %s to endpoint %s', async (base, endpoint, path) => {
  const { setupMintCookie } = await import(
    '../src/runtime/auth/plugin-mint-cookie.client'
  )
  setupMintCookie(app(base), endpoint)
  mintCookie = vi.mocked(beforeAuthStateChanged).mock
    .lastCall![1] as typeof mintCookie
  await mintCookie(user('a'))
  expect(post).toHaveBeenCalledWith(
    path,
    expect.objectContaining({
      baseURL: '',
      body: { token: 'a-token' },
    })
  )
})

it.each([
  [user('a'), 200],
  [user('a'), 204],
  [null, 200],
  [null, 201],
] as const)(
  'blocks a change to %s on HTTP %i and allows a retry',
  async (next, status) => {
    post.mockResolvedValueOnce({ status })
    await expect(mintCookie(next)).rejects.toThrow(
      'Unexpected session endpoint response'
    )
    await mintCookie(next)
    expect(post).toHaveBeenCalledTimes(2)
  }
)

it('warns when a background refresh receives a fallback page', async () => {
  post.mockResolvedValueOnce({ status: 200 })
  await refresh(null)
  expect(logger.warn).toHaveBeenCalledWith(
    'Failed to refresh the session cookie'
  )
})

it('clears the cookie only after a mint in flight has finished', async () => {
  const response = Promise.withResolvers<{ status: number }>()
  post.mockReturnValueOnce(response.promise)
  const first = user('a')
  const mint = mintCookie(first)
  await flush()
  const logout = mintCookie(null)
  await flush()
  expect(tokens()).toEqual(['a-token'])
  response.resolve({ status: 201 })
  await mint
  auth.currentUser = first
  await refresh(first)
  await logout
  expect(tokens()).toEqual(['a-token', undefined])
})

it.each([
  ['logout', null, undefined],
  ['a user switch', user('b'), 'b-token'],
] as const)(
  'blocks a sign-in whose token arrives after %s',
  async (_label, next, token) => {
    let resolveToken!: (token: string) => void
    const mint = mintCookie(
      user(
        'a',
        () =>
          new Promise((resolve) => {
            resolveToken = resolve
          })
      )
    )
    await mintCookie(next)
    resolveToken('a-token')
    await expect(mint).rejects.toThrow('Superseded')
    expect(tokens()).toEqual([token])
  }
)

it('does not mistake the initial signed-out notification for a logout', async () => {
  const token = Promise.withResolvers<string>()
  const attempt = mintCookie(user('a', () => token.promise))
  await refresh(null)
  token.resolve('a-token')
  await attempt
  expect(tokens()).toEqual(['a-token'])
})

it('blocks a sign-in if logout finishes during its POST while still signed out', async () => {
  await refresh(null)
  const response = Promise.withResolvers<{ status: number }>()
  post.mockReturnValueOnce(response.promise)
  const attempt = mintCookie(user('a'))
  await flush()
  const logout = refresh(null)
  expect(tokens()).toEqual([undefined, 'a-token'])
  const failed = user('b', async () => {
    throw new Error('No token')
  })
  await expect(mintCookie(failed)).rejects.toThrow('No token')
  response.resolve({ status: 201 })
  await expect(attempt).rejects.toThrow('Superseded')
  await logout
  expect(tokens()).toEqual([undefined, 'a-token', undefined])
})

it('discards a delayed token from an earlier sign-in with the same uid', async () => {
  let finish!: (token: string) => void
  const old = mintCookie(
    user(
      'a',
      () =>
        new Promise((resolve) => {
          finish = resolve
        })
    )
  )
  await mintCookie(null)
  await refresh(null)
  await mintCookie(user('a', async () => 'fresh'))
  finish('stale')
  await expect(old).rejects.toThrow('Superseded')
  expect(tokens()).toEqual([undefined, undefined, 'fresh'])
})

it('ignores an old user refresh until Firebase installs the new user', async () => {
  const previous = user('a')
  auth.currentUser = previous
  const next = user('b', async () => {
    await refresh(previous)
    return 'b-token'
  })
  await mintCookie(next)
  await refresh(previous)
  auth.currentUser = next
  await refresh(next)
  expect(tokens()).toEqual(['b-token', 'b-token'])
})

it('replays a deferred refresh if the new sign-in cannot get its token', async () => {
  const current = user('a')
  auth.currentUser = current
  const token = Promise.withResolvers<string>()
  const attempt = mintCookie(user('b', () => token.promise))
  await refresh(current)
  expect(tokens()).toEqual([])
  token.reject(new Error('No token'))
  await expect(attempt).rejects.toThrow('No token')
  await flush()
  expect(tokens()).toEqual(['a-token'])
})

it.each([
  ['logout', null, undefined],
  ['sign-in', user('c'), 'c-token'],
] as const)(
  'honours a %s from another tab during sign-in',
  async (_action, next, token) => {
    auth.currentUser = user('a')
    await refresh(auth.currentUser)
    const delayed = Promise.withResolvers<string>()
    const attempt = mintCookie(user('b', () => delayed.promise))
    await refresh(auth.currentUser)
    auth.currentUser = next
    await refresh(next)
    delayed.resolve('b-token')
    await expect(attempt).rejects.toThrow('Superseded')
    expect(tokens()).toEqual(['a-token', token])
  }
)

it('silently drops an earlier background refresh after a logout', async () => {
  const delayed = Promise.withResolvers<string>()
  auth.currentUser = user('a', () => delayed.promise)
  const background = refresh(auth.currentUser)
  await mintCookie(null)
  auth.currentUser = null
  await refresh(null)
  delayed.resolve('stale')
  await background
  expect(tokens()).toEqual([undefined, undefined])
})

it('checks queued sign-ins again before sending a POST', async () => {
  const first = Promise.withResolvers<{ status: number }>()
  post.mockReturnValueOnce(first.promise)
  const background = refresh(null)
  await flush()
  const old = mintCookie(user('a'))
  await flush()
  const latest = mintCookie(user('b'))
  first.resolve({ status: 204 })
  await expect(old).rejects.toThrow('Superseded')
  await Promise.all([background, latest])
  expect(tokens()).toEqual([undefined, 'b-token'])
})

it('restores the current session if a later middleware rejects the sign-in', async () => {
  auth.currentUser = user('a')
  await mintCookie(user('b'))
  vi.mocked(beforeAuthStateChanged).mock.lastCall![2]!()
  await flush()
  expect(tokens()).toEqual(['b-token', 'a-token'])
})

it('keeps a pending rollback when the next sign-in fails to get a token', async () => {
  const delayed = Promise.withResolvers<string>()
  auth.currentUser = user('a', () => delayed.promise)
  await mintCookie(user('b'))
  vi.mocked(beforeAuthStateChanged).mock.lastCall![2]!()
  const failed = user('c', async () => {
    throw new Error('No token')
  })
  await expect(mintCookie(failed)).rejects.toThrow('No token')
  delayed.resolve('a-token')
  await flush()
  expect(tokens()).toEqual(['b-token', 'a-token'])
})

it('does not roll back an older sign-in over a newer one', async () => {
  await mintCookie(user('a'))
  const next = user('b')
  const login = mintCookie(next)
  await flush()
  expect(tokens()).toEqual(['a-token'])
  vi.mocked(beforeAuthStateChanged).mock.lastCall![2]!()
  await login
  expect(tokens()).toEqual(['a-token', 'b-token'])
  auth.currentUser = next
  post.mockRejectedValueOnce(new Error('failed refresh'))
  await refresh(next)
  expect(tokens()).toEqual(['a-token', 'b-token', 'b-token'])
})

it('resyncs if Firebase fails to persist the user without calling onAbort', async () => {
  vi.useFakeTimers()
  try {
    auth.currentUser = user('a')
    await mintCookie(user('b'))
    await vi.advanceTimersByTimeAsync(30_000)
    expect(tokens()).toEqual(['b-token', 'a-token'])
    await mintCookie(null)
    expect(tokens()).toEqual(['b-token', 'a-token', undefined])
  } finally {
    vi.useRealTimers()
  }
})

it.each(['timeout', 'another tab'])(
  'ignores a late abort after an installation was interrupted by %s',
  async (reason) => {
    vi.useFakeTimers()
    try {
      await refresh(null)
      await mintCookie(user('a'))
      if (reason === 'timeout') {
        await vi.advanceTimersByTimeAsync(30_000)
      } else {
        auth.currentUser = user('c')
        await refresh(auth.currentUser)
      }
      const restored = reason === 'timeout' ? undefined : 'c-token'
      expect(tokens()).toEqual([undefined, 'a-token', restored])
      const next = user('b')
      await mintCookie(next)
      vi.mocked(beforeAuthStateChanged).mock.lastCall![2]!()
      await vi.advanceTimersByTimeAsync(0)
      expect(tokens()).toEqual([undefined, 'a-token', restored, 'b-token'])
      auth.currentUser = next
      await refresh(next)
      expect(tokens().at(-1)).toBe('b-token')
      await mintCookie(user('c'))
      vi.mocked(beforeAuthStateChanged).mock.lastCall![2]!()
      await vi.advanceTimersByTimeAsync(0)
      expect(tokens().slice(-2)).toEqual(['c-token', 'b-token'])
    } finally {
      vi.useRealTimers()
    }
  }
)

it('resumes immediate rollback when an interrupted user is installed late', async () => {
  const first = user('a')
  await refresh(null)
  await mintCookie(first)
  auth.currentUser = user('b')
  await refresh(auth.currentUser)
  auth.currentUser = first
  await refresh(first)
  await mintCookie(user('c'))
  vi.mocked(beforeAuthStateChanged).mock.lastCall![2]!()
  await flush()
  expect(tokens().slice(-2)).toEqual(['c-token', 'a-token'])
})

it('keeps immediate rollback after a remote logout and a local logout abort', async () => {
  auth.currentUser = user('a')
  await refresh(auth.currentUser)
  await mintCookie(null)
  auth.currentUser = null
  await refresh(null)
  vi.mocked(beforeAuthStateChanged).mock.lastCall![2]!()
  await mintCookie(user('b'))
  vi.mocked(beforeAuthStateChanged).mock.lastCall![2]!()
  await flush()
  expect(tokens().slice(-2)).toEqual(['b-token', undefined])
})

it('does not mistake a remote logout for completion of a timed-out logout', async () => {
  vi.useFakeTimers()
  try {
    auth.currentUser = user('a')
    await refresh(auth.currentUser)
    await mintCookie(null)
    await vi.advanceTimersByTimeAsync(30_000)
    auth.currentUser = null
    await refresh(null)
    await mintCookie(user('b'))
    vi.mocked(beforeAuthStateChanged).mock.lastCall![2]!()
    await vi.advanceTimersByTimeAsync(0)
    expect(tokens().at(-1)).toBe('b-token')
    vi.mocked(beforeAuthStateChanged).mock.lastCall![2]!()
    await vi.advanceTimersByTimeAsync(0)
    expect(tokens().slice(-2)).toEqual(['b-token', undefined])
  } finally {
    vi.useRealTimers()
  }
})

it('handles a failed background POST without rejecting the listener', async () => {
  auth.currentUser = user('a')
  post.mockRejectedValueOnce(new Error('failed'))
  await refresh(auth.currentUser)
  expect(logger.warn).toHaveBeenCalledTimes(1)
  expect(logger.warn).toHaveBeenCalledWith(
    'Failed to refresh the session cookie'
  )
  await mintCookie(null)
  expect(tokens()).toEqual(['a-token', undefined])
})

it('rejects when the server fails and still sends later requests', async () => {
  auth.currentUser = user('b')
  post.mockRejectedValueOnce(new Error('failed'))
  await expect(mintCookie(user('a'))).rejects.toThrow('failed')
  await refresh(auth.currentUser)
  await mintCookie(null)
  expect(tokens()).toEqual(['a-token', 'b-token', undefined])
})

it('logs out after a request that never settles times out', async () => {
  vi.useFakeTimers()
  try {
    post.mockImplementationOnce(
      (_url, { timeout }) =>
        new Promise((_resolve, reject) => {
          setTimeout(() => reject(new Error('timeout')), timeout)
        })
    )
    const mint = expect(mintCookie(user('a'))).rejects.toThrow('timeout')
    await vi.advanceTimersByTimeAsync(0)
    const logout = mintCookie(null)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(tokens()).toEqual(['a-token'])
    await vi.advanceTimersByTimeAsync(20_000)
    await Promise.all([mint, logout])
    expect(tokens()).toEqual(['a-token', undefined])
  } finally {
    vi.useRealTimers()
  }
})
