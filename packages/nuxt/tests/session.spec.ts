import { createServer } from 'node:http'
import { createApp, toNodeListener } from 'h3'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import handler from '../src/runtime/auth/api.session-verification'

const { mint, auth, verify } = vi.hoisted(() => ({
  verify: vi.fn(async () => ({ iat: Math.floor(Date.now() / 1000) })),
  mint: vi.fn().mockResolvedValue('test-session'),
  auth: { sessionCookie: true as boolean | { maxAge: number } },
}))

vi.mock('nitropack/runtime', () => ({
  useRuntimeConfig: () => ({
    public: { vuefire: { config: { projectId: 'demo-vuefire' } } },
    vuefire: { auth },
  }),
}))
vi.mock('vuefire/server', () => ({ ensureAdminApp: vi.fn() }))
vi.mock('firebase-admin/auth', () => ({
  getAuth: () => ({
    verifyIdToken: verify,
    createSessionCookie: mint,
  }),
}))

describe('session verification', () => {
  const server = createServer(toNodeListener(createApp().use(handler)))
  beforeAll(
    () =>
      new Promise<void>((resolve) => {
        server.listen(0, '127.0.0.1', resolve)
      })
  )
  afterAll(
    () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()))
      })
  )

  async function post(token?: string) {
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Missing port')
    const response = await fetch(`http://127.0.0.1:${address.port}/`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token }),
    })
    await response.text()
    return response
  }

  it.each([
    [true, 432000],
    [{ maxAge: 600 }, 600],
  ] as const)(
    'uses seconds for the browser with %j',
    async (options, seconds) => {
      auth.sessionCookie = options
      const response = await post('test-token')
      expect(response.status).toBe(201)
      expect(mint).toHaveBeenCalledWith('test-token', { expiresIn: 432000000 })
      const cookie = response.headers.get('set-cookie')!.split('; ')
      expect(cookie).toEqual(
        expect.arrayContaining([
          '__session=test-session',
          `Max-Age=${seconds}`,
          'HttpOnly',
          'Secure',
        ])
      )
    }
  )

  it.each([
    'auth/argument-error',
    'auth/invalid-id-token',
    'auth/id-token-expired',
    'auth/id-token-revoked',
  ])('clears the cookie and rejects %s', async (code) => {
    mint.mockClear()
    verify.mockRejectedValueOnce({ code })
    const response = await post('invalid')
    expect(response.status).toBe(401)
    expect(response.headers.get('set-cookie')).toContain('Max-Age=0')
    expect(mint).not.toHaveBeenCalled()
  })

  it('does not sign out the user on an Admin SDK outage', async () => {
    verify.mockRejectedValueOnce({ code: 'auth/internal-error' })
    const response = await post('test-token')
    expect(response.status).toBe(500)
    expect(response.headers.has('set-cookie')).toBe(false)
  })

  it('clears the cookie on sign-out', async () => {
    const response = await post()
    expect(response.status).toBe(204)
    expect(response.headers.get('set-cookie')).toContain('Max-Age=0')
  })
})
