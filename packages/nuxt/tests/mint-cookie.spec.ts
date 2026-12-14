import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { beforeAuthStateChanged, type User } from 'firebase/auth'

vi.mock('#imports', () => ({ defineNuxtPlugin: (plugin: unknown) => plugin }))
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

beforeEach(async () => {
  vi.resetModules()
  post.mockReset().mockResolvedValue('')
  vi.stubGlobal('$fetch', post)
  const { default: plugin } = await import(
    '../src/runtime/auth/plugin-mint-cookie.client'
  )
  ;(plugin as unknown as (app: unknown) => void)({ $firebaseAuth: {} })
  mintCookie = vi.mocked(beforeAuthStateChanged).mock
    .lastCall![1] as typeof mintCookie
})
afterEach(() => vi.unstubAllGlobals())

it('clears the cookie only after a mint in flight has finished', async () => {
  let finishMint!: () => void
  post.mockReturnValueOnce(
    new Promise<void>((resolve) => {
      finishMint = resolve
    })
  )
  const mint = mintCookie(user('a'))
  await flush()
  const logout = mintCookie(null)
  await flush()
  expect(tokens()).toEqual(['a-token'])
  finishMint()
  await Promise.all([mint, logout])
  expect(tokens()).toEqual(['a-token', undefined])
})

it.each([
  ['logout', null, undefined],
  ['a user switch', user('b'), 'b-token'],
] as const)(
  'skips a mint whose token arrives after %s',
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
    await mint
    expect(tokens()).toEqual([token])
  }
)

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
  await mintCookie(user('a', async () => 'fresh'))
  finish('stale')
  await old
  expect(tokens()).toEqual([undefined, 'fresh'])
})

it('sends a token whose refresh starts another mint', async () => {
  const pending = user('a', () => new Promise(() => {}))
  await mintCookie(
    user('a', async () => {
      void mintCookie(pending)
      return 'a-token'
    })
  )
  expect(tokens()).toEqual(['a-token'])
})

it('rejects when the server fails and still sends later requests', async () => {
  post.mockRejectedValueOnce(new Error('failed'))
  await expect(mintCookie(user('a'))).rejects.toThrow('failed')
  await mintCookie(null)
  expect(tokens()).toEqual(['a-token', undefined])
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
