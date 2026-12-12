import { fileURLToPath } from 'node:url'
import { describe, it, expect } from 'vitest'
import { setup, $fetch, url } from '@nuxt/test-utils/e2e'

describe('ssr', async () => {
  await setup({
    rootDir: fileURLToPath(new URL('./fixtures/basic', import.meta.url)),
    browser: false,
    env: {
      FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
      FIREBASE_CONFIG: JSON.stringify({ projectId: 'demo-vuefire' }),
    },
  })

  it('renders the configured Firebase app on the server', async () => {
    const html = await $fetch<string>('/')
    expect(html).toContain('<div>demo-vuefire</div>')
    expect(html).toContain('FirestoreValue')
    expect(html).toContain('AQID')
  })

  it('mints a session from the Auth emulator and clears it on rejection and logout', async () => {
    const signup = await fetch(
      'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ returnSecureToken: true }),
      }
    )
    expect(signup.ok).toBe(true)
    const { idToken } = await signup.json()
    expect(idToken).toBeTypeOf('string')

    const post = (token?: string) =>
      fetch(url('/api/__session'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token }),
      })
    const session = await post(idToken)
    expect(session.status).toBe(201)
    const cookie = session.headers.get('set-cookie')
    expect(cookie).toMatch(/^__session=.+;/)
    expect(cookie).toContain('Max-Age=432000')
    expect(cookie).toContain('HttpOnly')
    expect(cookie).toContain('Secure')

    const rejected = await post('invalid')
    expect(rejected.status).toBe(401)
    expect(rejected.headers.get('set-cookie')).toContain('Max-Age=0')
    const logout = await post()
    expect(logout.status).toBe(204)
    expect(logout.headers.get('set-cookie')).toContain('Max-Age=0')
  })
})
