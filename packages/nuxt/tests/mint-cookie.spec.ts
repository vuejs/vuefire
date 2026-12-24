import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { NuxtApp } from '#app'
import {
  beforeAuthStateChanged,
  onIdTokenChanged,
  type Auth,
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
const user = (
  uid: string,
  getIdToken = async () => uid + '-token',
  signInProvider = 'google.com'
) =>
  ({
    uid,
    getIdToken,
    getIdTokenResult: async () => ({
      token: await getIdToken(),
      signInProvider,
    }),
  }) as unknown as User

let mintCookie: (user: User | null) => Promise<void>
let refresh: (user: User | null) => void | Promise<void>
let ready: Promise<void>
const auth = {
  currentUser: null as User | null,
  app: {
    name: '[DEFAULT]',
    options: { apiKey: 'demo-key', authDomain: 'demo.example' },
  },
}
const app = (baseURL: string, tenantId?: string) =>
  ({
    $firebaseAuth: auth,
    payload: {},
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
  await setup()
})
afterEach(() => vi.unstubAllGlobals())

async function setup(
  restored = true,
  base = '/',
  endpoint = '/api/__session',
  redirect = !restored
) {
  const { setupMintCookie, captureRedirect } = await import(
    '../src/runtime/auth/plugin-mint-cookie.client'
  )
  if (!restored) {
    vi.stubGlobal('sessionStorage', {
      getItem: (key: string) =>
        redirect && key === 'firebase:pendingRedirect:demo-key:[DEFAULT]'
          ? '"true"'
          : null,
    })
    captureRedirect(auth.app as Auth['app'])
  }
  const nuxtApp = app(base)
  ready = setupMintCookie(nuxtApp, endpoint)
  mintCookie = vi.mocked(beforeAuthStateChanged).mock
    .lastCall![1] as typeof mintCookie
  refresh = vi.mocked(onIdTokenChanged).mock.lastCall![1] as typeof refresh
  if (restored) {
    await refresh(null)
    post.mockClear()
  }
  return nuxtApp
}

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

    const next = Object.assign(user('same'), {
      tenantId: tenantId ?? null,
    })
    await expect(prepare(next)).rejects.toThrow('Sign out')
    expect(post).not.toHaveBeenCalled()
    auth.currentUser = next
    await changed(auth.currentUser)
    expect(tokens()).toEqual(['same-token'])
    auth.currentUser = null
    await changed(null)
    expect(tokens()).toEqual(['same-token', undefined])
  }
)

it('keeps later Nuxt plugins behind restoration and blocks their failed session POST', async () => {
  await setup(false)
  const signIn = vi.fn(() => mintCookie(user('next')))
  const login = ready.then(signIn)
  await flush()
  expect(signIn).not.toHaveBeenCalled()
  post
    .mockResolvedValueOnce({ status: 204 })
    .mockResolvedValueOnce({ status: 200 })
  await refresh(null)
  await expect(login).rejects.toThrow('Unexpected session endpoint response')
  expect(tokens()).toEqual([undefined, 'next-token'])
})

it('blocks a redirect if the session endpoint rejects it before restoration', async () => {
  await setup(false)
  post.mockResolvedValueOnce({ status: 200 })
  await expect(mintCookie(user('next'))).rejects.toThrow(
    'Unexpected session endpoint response'
  )
  expect(post.mock.calls[0]?.[1].headers['x-vuefire-verify-only']).toBe('1')
  auth.currentUser = Object.assign(user('old'), { tenantId: 'previous' })
  await refresh(auth.currentUser)
  await ready
  expect(post).toHaveBeenCalledTimes(1)
})

it('keeps the session if refreshing a redirect token fails before the POST', async () => {
  await setup(false)
  const next = user('next', async () => {
    throw new Error('Token refresh failed')
  })
  await expect(mintCookie(next)).rejects.toThrow('Token refresh failed')
  await refresh(null)
  await ready
  expect(post).not.toHaveBeenCalled()
  await refresh(null)
  expect(tokens()).toEqual([undefined])
})

it('waits for conditional sign-out of the SSR account after a failed redirect', async () => {
  const nuxtApp = await setup(false)
  nuxtApp.payload.vuefireSessionHash = 'rendered-session'
  const next = user('next', async () => {
    throw new Error('Token refresh failed')
  })
  await expect(mintCookie(next)).rejects.toThrow('Token refresh failed')
  const logout = Promise.withResolvers<{ status: number }>()
  post.mockReturnValueOnce(logout.promise)
  const started = vi.fn()
  const startup = ready.then(started)
  const guest = refresh(null)
  await flush()
  expect(started).not.toHaveBeenCalled()
  expect(post.mock.lastCall?.[1].body).toEqual({
    sessionToClear: 'rendered-session',
  })
  logout.resolve({ status: 204 })
  await guest
  await startup
  expect(started).toHaveBeenCalledOnce()
  await refresh(null)
  expect(post.mock.lastCall?.[1].body).not.toHaveProperty('sessionToClear')
})

it('stops startup if a failed redirect cannot clear the rendered session', async () => {
  const nuxtApp = await setup(false)
  nuxtApp.payload.vuefireSessionHash = 'rendered-session'
  post.mockRejectedValueOnce(new Error('Unauthorized'))
  await expect(mintCookie(user('next'))).rejects.toThrow('Unauthorized')
  post.mockRejectedValueOnce(new Error('Unavailable'))
  const startup = expect(ready).rejects.toThrow(
    'Failed to establish the redirect session'
  )
  await refresh(null)
  await startup
})

it.each(['1', '0', null])(
  'checks a path-scoped cookie on the SSR page before logout (match: %s)',
  async (match) => {
    const nuxtApp = await setup(false, '/', '/accounting')
    nuxtApp.payload.vuefireSessionHash = 'rendered-session'
    nuxtApp.payload.vuefireSessionPath = '/account'
    const href = 'https://app.example.com/account'
    vi.stubGlobal('window', { location: { href } })
    const check = vi.fn().mockResolvedValue(
      new Response(null, {
        headers: match ? { 'x-vuefire-session-match': match } : {},
      })
    )
    vi.stubGlobal('fetch', check)
    post.mockRejectedValueOnce(new Error('Unauthorized'))
    await expect(mintCookie(user('next'))).rejects.toThrow('Unauthorized')
    const startup = match
      ? ready
      : expect(ready).rejects.toThrow(
          'Failed to establish the redirect session'
        )
    await refresh(null)
    await startup
    expect(check).toHaveBeenCalledWith(
      href,
      expect.objectContaining({
        method: 'HEAD',
        headers: { 'x-vuefire-check-session': 'rendered-session' },
      })
    )
    expect(tokens()).toEqual(
      match === '1' ? ['next-token', undefined] : ['next-token']
    )
    if (match === '1')
      expect(post.mock.lastCall?.[1].body).not.toHaveProperty('sessionToClear')
  }
)

it.each(['rejected', 'aborted', 'pending'])(
  'keeps the shared cookie when a redirect falls back to a guest (%s)',
  async (state) => {
    await setup(false)
    const verify = Promise.withResolvers<{ status: number }>()
    post.mockReturnValueOnce(verify.promise)
    const login = mintCookie(user('next'))
    await flush()
    if (state === 'pending') await refresh(null)
    if (state === 'aborted') {
      verify.resolve({ status: 201 })
      await login
      vi.mocked(beforeAuthStateChanged).mock.lastCall![2]!()
    } else {
      const error = Object.assign(new Error('Unauthorized'), {
        response: new Response(null, { status: 401 }),
      })
      verify.reject(error)
      await expect(login).rejects.toBe(error)
    }
    if (state !== 'pending') await refresh(null)
    await ready
    await flush()
    expect(tokens()).toEqual(['next-token'])
    await refresh(null)
    expect(tokens()).toEqual(['next-token', undefined])
  }
)

it.each([201, 200])(
  'waits for the cookie write when restoration finishes during verification (HTTP %i)',
  async (status) => {
    await setup(false)
    const verify = Promise.withResolvers<{ status: number }>()
    const write = Promise.withResolvers<{ status: number }>()
    post.mockReturnValueOnce(verify.promise).mockReturnValueOnce(write.promise)
    const next = user('next')
    const installed = vi.fn()
    const login = mintCookie(next).then(installed)
    await flush()
    expect(post.mock.calls[0]?.[1].headers['x-vuefire-verify-only']).toBe('1')
    await refresh(null)
    verify.resolve({ status: 201 })
    await flush()
    expect(installed).not.toHaveBeenCalled()
    expect(tokens()).toEqual(['next-token', 'next-token'])
    expect(
      post.mock.calls[1]?.[1].headers['x-vuefire-verify-only']
    ).toBeUndefined()
    write.resolve({ status })
    if (status === 200) {
      await expect(login).rejects.toThrow(
        'Unexpected session endpoint response'
      )
      return
    }
    await login
    vi.mocked(beforeAuthStateChanged).mock.lastCall![2]!()
    await flush()
    expect(tokens()).toEqual(['next-token', 'next-token', undefined])
  }
)

it('does not overwrite a foreign session restored during verification', async () => {
  await setup(false)
  const verify = Promise.withResolvers<{ status: number }>()
  post.mockReturnValueOnce(verify.promise)
  const login = mintCookie(user('next'))
  await flush()
  auth.currentUser = Object.assign(user('old'), { tenantId: 'previous' })
  await refresh(auth.currentUser)
  verify.resolve({ status: 201 })
  await expect(login).rejects.toThrow('Sign out')
  expect(tokens()).toEqual(['next-token'])
})

it('drops a verification superseded by logout during restoration', async () => {
  await setup(false)
  const verify = Promise.withResolvers<{ status: number }>()
  post.mockReturnValueOnce(verify.promise)
  const login = mintCookie(user('next'))
  await flush()
  await refresh(null)
  const logout = mintCookie(null)
  verify.resolve({ status: 201 })
  await expect(login).rejects.toThrow('Superseded')
  await logout
  expect(tokens()).toEqual(['next-token', undefined])
})

it.each([
  ['custom', 201],
  ['custom', 500],
  ['password', 201],
  ['phone', 201],
  ['anonymous', 201],
  ['google.com', 201],
  ['google.com', 500],
] as const)(
  'blocks early %s sign-in until the cookie write completes (HTTP %i)',
  async (provider, status) => {
    await setup(false, '/', '/api/__session', provider !== 'google.com')
    const next = user('early', undefined, provider)
    const write = Promise.withResolvers<{ status: number }>()
    post.mockImplementation((_url, { headers }) =>
      headers['x-vuefire-verify-only'] ? { status: 201 } : write.promise
    )
    const installed = vi.fn()
    const login = mintCookie(next).then(installed)
    await flush()
    expect(installed).not.toHaveBeenCalled()
    await refresh(null)
    await flush()
    expect(installed).not.toHaveBeenCalled()
    expect(tokens()).toEqual(['early-token'])
    expect(
      post.mock.lastCall?.[1].headers['x-vuefire-verify-only']
    ).toBeUndefined()
    write.resolve({ status })
    if (status === 500) {
      await expect(login).rejects.toThrow(
        'Unexpected session endpoint response'
      )
      expect(installed).not.toHaveBeenCalled()
    } else {
      await login
      expect(installed).toHaveBeenCalledOnce()
      auth.currentUser = next
      await refresh(next)
    }
  }
)

it('tolerates session storage being unavailable during redirect detection', async () => {
  const { captureRedirect } = await import(
    '../src/runtime/auth/plugin-mint-cookie.client'
  )
  vi.stubGlobal('sessionStorage', {
    getItem: () => {
      throw new Error('storage disabled')
    },
  })
  expect(() => captureRedirect(auth.app as Auth['app'])).not.toThrow()
})

it('checks the restored tenant before writing an early custom token session', async () => {
  await setup(false)
  const login = mintCookie(user('early', undefined, 'custom'))
  await flush()
  auth.currentUser = Object.assign(user('previous'), { tenantId: 'other' })
  await refresh(auth.currentUser)
  await expect(login).rejects.toThrow('Sign out')
  expect(post).not.toHaveBeenCalled()
})

it('does not replace a pending redirect with another uninstalled user', async () => {
  await setup(false)
  const first = user('first')
  await mintCookie(first)
  await expect(mintCookie(user('second'))).rejects.toThrow(/redirect/i)
  auth.currentUser = first
  await refresh(first)
  await ready
  expect(tokens()).toEqual(['first-token', 'first-token'])
})

it('finishes a redirect session POST before running later plugins', async () => {
  await setup(false)
  const next = user('next')
  await mintCookie(next)
  const response = Promise.withResolvers<{ status: number }>()
  post.mockReturnValueOnce(response.promise)
  auth.currentUser = next
  const sync = refresh(next)
  const mounted = vi.fn()
  const start = ready.then(mounted)
  await flush()
  expect(mounted).not.toHaveBeenCalled()
  response.resolve({ status: 201 })
  await Promise.all([start, sync])
  expect(mounted).toHaveBeenCalledTimes(1)
})

it.each(['rejection', 'timeout'])(
  'stops Nuxt startup on redirect commit %s',
  async (failure) => {
    vi.useFakeTimers()
    try {
      await setup(false)
      const next = user('redirect')
      await mintCookie(next)
      const response = Promise.withResolvers<{ status: number }>()
      post.mockReturnValueOnce(response.promise)
      auth.currentUser = next
      const failed = expect(ready).rejects.toThrow(
        'Failed to establish the redirect session'
      )
      void refresh(next)
      await vi.advanceTimersByTimeAsync(0)
      expect(tokens()).toEqual(['redirect-token', 'redirect-token'])
      const signal = post.mock.calls[1]![1].signal as AbortSignal
      expect(signal.aborted).toBe(false)
      if (failure === 'timeout') {
        await vi.advanceTimersByTimeAsync(30_000)
        expect(signal.aborted).toBe(true)
      }
      response.reject(new Error('network failure'))
      await failed
      await refresh(next)
      expect(post).toHaveBeenCalledTimes(2)
    } finally {
      vi.useRealTimers()
    }
  }
)

it('does not release Nuxt when redirect verification succeeds but installation is late', async () => {
  vi.useFakeTimers()
  try {
    await setup(false)
    const getToken = vi.fn(async () => 'redirect-token')
    const next = user('redirect', getToken)
    await mintCookie(next)
    const mounted = vi.fn()
    const start = ready.then(mounted).catch((error: Error) => error.message)
    await vi.advanceTimersByTimeAsync(30_000)
    expect(mounted).not.toHaveBeenCalled()
    expect(await start).toBe('Failed to establish the redirect session')
    auth.currentUser = next
    await refresh(next)
    await refresh(next)
    expect(getToken).toHaveBeenCalledTimes(1)
    expect(tokens()).toEqual(['redirect-token'])
    expect(post.mock.calls[0]?.[1].headers['x-vuefire-verify-only']).toBe('1')
    await mintCookie(user('redirect'))
    expect(tokens()).toEqual(['redirect-token', 'redirect-token'])
  } finally {
    vi.useRealTimers()
  }
})

it('skips the queued redirect write when the token arrives after timeout', async () => {
  vi.useFakeTimers()
  try {
    await setup(false)
    const token = Promise.withResolvers<string>()
    const getToken = vi.fn(() => token.promise).mockResolvedValueOnce('verify')
    const next = user('redirect', getToken)
    await mintCookie(next)
    auth.currentUser = next
    const failed = expect(ready).rejects.toThrow(
      'Failed to establish the redirect session'
    )
    const sync = refresh(next)
    await refresh(next)
    await vi.advanceTimersByTimeAsync(30_000)
    await failed
    token.resolve('late')
    await sync
    expect(tokens()).toEqual(['verify'])
    expect(getToken).toHaveBeenCalledTimes(2)
  } finally {
    vi.useRealTimers()
  }
})

it('releases Nuxt after silent restoration failure without bypassing the blocking POST', async () => {
  vi.useFakeTimers()
  try {
    await setup(false)
    await vi.advanceTimersByTimeAsync(30_000)
    await ready
    await expect(mintCookie(user('early'))).rejects.toThrow('timed out')
    expect(post).not.toHaveBeenCalled()
    await refresh(null)
    await mintCookie(user('later'))
    expect(tokens()).toEqual([undefined, 'later-token'])
  } finally {
    vi.useRealTimers()
  }
})

it.each(['abort', 'success'])(
  'waits for the first installed user after redirect middleware (%s)',
  async (result) => {
    await setup(false)
    const next = user('next')
    await mintCookie(next)
    expect(post.mock.calls[0]?.[1].headers['x-vuefire-verify-only']).toBe('1')
    if (result === 'abort') {
      vi.mocked(beforeAuthStateChanged).mock.lastCall![2]!()
      auth.currentUser = Object.assign(user('old'), { tenantId: 'previous' })
      await refresh(auth.currentUser)
    } else {
      auth.currentUser = next
      await refresh(next)
    }
    expect(tokens()).toEqual(
      result === 'success' ? ['next-token', 'next-token'] : ['next-token']
    )
    expect(
      post.mock.calls[1]?.[1].headers['x-vuefire-verify-only']
    ).toBeUndefined()
  }
)

it.each([
  ['/', '/mint', '/mint'],
  ['/store/', '/store-session', '/store/store-session'],
  ['/store', '/store/mint', '/store/store/mint'],
  ['/api/', '/api/__session', '/api/api/__session'],
])('posts within base %s to endpoint %s', async (base, endpoint, path) => {
  await setup(true, base, endpoint)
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
  await setup(false)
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
  await setup(false)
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
  await setup(false)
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
