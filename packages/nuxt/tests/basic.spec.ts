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

  it('isolates anonymous SSR payloads across requests', async () => {
    const first = await $fetch<string>('/?leak=visitor-a-only-token')
    expect(first).toContain('visitor-a-only-token')

    const second = await $fetch<string>('/')
    expect(second).not.toContain('visitor-a-only-token')
  })

  it('rejects cross-site and non-JSON CSRF attempts on POST /api/__session', async () => {
    const formPost = await fetch(url('/api/__session'), {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: 'token=attacker-token',
    })
    expect(formPost.status).toBe(403)
    expect(formPost.headers.get('set-cookie')).toBeNull()

    const textPost = await fetch(url('/api/__session'), {
      method: 'POST',
      headers: { 'content-type': 'text/plain' },
      body: JSON.stringify({ token: 'attacker-token' }),
    })
    expect(textPost.status).toBe(403)
    expect(textPost.headers.get('set-cookie')).toBeNull()

    const crossOrigin = await fetch(url('/api/__session'), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'https://evil.example',
      },
      body: JSON.stringify({ token: 'attacker-token' }),
    })
    expect(crossOrigin.status).toBe(403)
    expect(crossOrigin.headers.get('set-cookie')).toBeNull()

    const nullOrigin = await fetch(url('/api/__session'), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'null',
      },
      body: JSON.stringify({ token: 'attacker-token' }),
    })
    expect(nullOrigin.status).toBe(403)
    expect(nullOrigin.headers.get('set-cookie')).toBeNull()

    const crossSiteFetch = await fetch(url('/api/__session'), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'sec-fetch-site': 'cross-site',
      },
      body: JSON.stringify({ token: 'attacker-token' }),
    })
    expect(crossSiteFetch.status).toBe(403)
    expect(crossSiteFetch.headers.get('set-cookie')).toBeNull()

    const crossReferer = await fetch(url('/api/__session'), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        referer: 'https://evil.example/page',
      },
      body: JSON.stringify({ token: 'attacker-token' }),
    })
    expect(crossReferer.status).toBe(403)
    expect(crossReferer.headers.get('set-cookie')).toBeNull()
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

    const origin = new URL(url('/')).origin
    const post = (token?: string) =>
      fetch(url('/api/__session'), {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin,
          'sec-fetch-site': 'same-origin',
          'x-requested-with': 'XMLHttpRequest',
        },
        body: JSON.stringify({ token }),
      })
    const session = await post(idToken)
    expect(session.status).toBe(201)
    const cookie = session.headers.get('set-cookie')
    expect(cookie).toMatch(/^__session=.+;/)
    expect(cookie).toContain('Max-Age=432000')
    expect(cookie).toContain('HttpOnly')
    expect(cookie).toContain('Secure')

    // Revocation checks also look up the user, who may have been deleted
    // since the client obtained its ID token.
    const removed = await fetch(
      'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:delete?key=demo-key',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    )
    expect(removed.ok).toBe(true)
    const deletedUser = await post(idToken)
    expect(deletedUser.status).toBe(401)
    expect(deletedUser.headers.get('set-cookie')).toContain('Max-Age=0')

    const rejected = await post('invalid')
    expect(rejected.status).toBe(401)
    expect(rejected.headers.get('set-cookie')).toContain('Max-Age=0')
    const logout = await post()
    expect(logout.status).toBe(204)
    expect(logout.headers.get('set-cookie')).toContain('Max-Age=0')
  })
})
