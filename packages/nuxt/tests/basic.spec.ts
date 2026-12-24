import { hash, randomUUID } from 'node:crypto'
import { cpSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, it, expect, vi } from 'vitest'
import { initializeApp, deleteApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { chromium, type Browser } from 'playwright-core'
import { setup, $fetch, url } from '@nuxt/test-utils/e2e'

describe('ssr', async () => {
  vi.stubEnv('VUEFIRE_EMULATORS', 'true')
  vi.stubEnv('GOOGLE_APPLICATION_CREDENTIALS', undefined)
  vi.stubEnv('FIREBASE_PRIVATE_KEY', undefined)
  vi.stubEnv('FIREBASE_AUTH_EMULATOR_HOST', '127.0.0.1:9099')
  const admin = initializeApp({ projectId: 'demo-vuefire' }, 'session-tests')
  // A symlink would resolve to the app's own VueFire and mask duplicate injection keys.
  const layer = join(import.meta.dirname, '.tmp', 'layer-' + randomUUID())
  beforeAll(() => {
    cpSync(join(import.meta.dirname, 'fixtures/layer'), layer, {
      recursive: true,
    })
    const local = join(layer, 'node_modules/vuefire')
    const root = join(import.meta.dirname, '../../..')
    cpSync(join(root, 'package.json'), join(local, 'package.json'))
    cpSync(join(root, 'dist'), join(local, 'dist'), { recursive: true })
  })
  afterAll(async () => {
    rmSync(layer, { recursive: true, force: true })
    await deleteApp(admin)
    vi.unstubAllEnvs()
  })
  let clientLookup = ''
  await setup({
    rootDir: fileURLToPath(new URL('./fixtures/basic', import.meta.url)),
    nuxtConfig: {
      extends: [layer],
      hooks: {
        'vite:extendConfig'(config, { isClient }) {
          if (!isClient) return
          if (!config.plugins) throw new Error('Expected Vite client plugins')
          config.plugins.push({
            name: 'test-firestore-codecs',
            enforce: 'post',
            transform(code, id) {
              if (id.endsWith('/firestore/ssr-sdk.mjs')) clientLookup = code
            },
          })
        },
      },
    },
    browser: false,
    env: {
      GOOGLE_APPLICATION_CREDENTIALS: '',
      FIREBASE_PRIVATE_KEY: '',
      FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
      FIREBASE_CONFIG: JSON.stringify({ projectId: 'demo-vuefire' }),
    },
  })

  it('imports the installed Firestore codecs by name in the client build', () => {
    expect(clientLookup).toContain('VectorValue')
    expect(clientLookup).toContain('BsonObjectId')
    expect(clientLookup).not.toMatch(/import\s*\*/)
  })

  it('renders the configured Firebase app on the server', async () => {
    const html = await $fetch<string>('/')
    expect(html).toContain('<div>demo-vuefire</div>')
    expect(html).toContain('>server:archive,archive,reports,(default)</div>')
    expect(html).toContain('FirestoreValue')
    expect(html).toContain('AQID')
  })

  it.each([
    ['archive', ''],
    ['archive', '&clear=1'],
    ['archive', '&clear=1&replace=1'],
    ['(default)', '&primary=1'],
  ])('applies app:rendered filters to %s with %s', async (database, query) => {
    const id = randomUUID()
    const endpoint = `http://127.0.0.1:8080/v1/projects/demo-vuefire/databases/${database}/documents/__tests/${id}`
    const result = await fetch(endpoint, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fields: { name: { stringValue: 'private-profile' } },
      }),
    })
    expect(result.ok).toBe(true)
    try {
      const html = await $fetch<string>(`/?filter=${id}${query}`)
      expect(html).not.toContain('private-profile')
      expect(html).toContain('AQID')
    } finally {
      await fetch(endpoint, { method: 'DELETE' })
    }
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

  async function createSession() {
    const signup = await fetch(
      'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ returnSecureToken: true }),
      }
    )
    expect(signup.ok).toBe(true)
    const { idToken, localId: uid } = await signup.json()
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
    const sessionCookie = cookie?.split(';')[0]
    if (!sessionCookie) throw new Error('Missing session cookie')
    return { uid, idToken, cookie: sessionCookie, post }
  }

  async function render(cookie?: string) {
    const response = await fetch(url('/'), {
      headers: cookie ? { cookie } : {},
    })
    expect(response.status).toBe(200)
    const html = await response.text()
    expect(html).not.toContain('stsTokenManager')
    expect(html).not.toContain('refreshToken')
    return { html, cache: response.headers.get('cache-control') }
  }

  it('clears the rendered session on redirect failure without clearing a replacement', async () => {
    const [first, second] = await Promise.all([
      createSession(),
      createSession(),
    ])
    const { html } = await render(first.cookie)
    const sessionToClear = hash(
      'sha256',
      first.cookie.slice('__session='.length)
    )
    expect(html).toContain(sessionToClear)
    expect(html).not.toContain(first.cookie.slice('__session='.length))
    for (const { cookie } of [first, second]) {
      const response = await fetch(url('/api/__session'), {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify({ sessionToClear }),
      })
      expect(response.status).toBe(204)
      if (cookie === first.cookie)
        expect(response.headers.get('set-cookie')).toContain('Max-Age=0')
      else expect(response.headers.has('set-cookie')).toBe(false)
    }
  })

  it('keeps the request app after await in plugins and middleware (#1573, #1596)', async () => {
    const [a, b] = await Promise.all([createSession(), createSession()])
    async function check(cookie?: string) {
      const response = await fetch(url('/?context=1'), {
        headers: cookie ? { cookie } : {},
      })
      expect(response.status).toBe(200)
      expect(response.headers.get('x-plugin-context')).toBe('matched')
      expect(response.headers.get('x-middleware-context')).toBe('matched')
    }
    await Promise.all([
      check(a.cookie),
      check(a.cookie),
      check(b.cookie),
      check(),
    ])
  })

  it('keeps the anonymous session local when reloading the user during SSR', async () => {
    const { cookie } = await createSession()
    const html = await $fetch<string>('/?reload=1', { headers: { cookie } })
    expect(html).toMatch(/data-anonymous[^>]*>true</)
  })

  it('isolates concurrent authenticated and anonymous SSR requests', async () => {
    const [a, b] = await Promise.all([createSession(), createSession()])
    const [first, second, guest] = await Promise.all([
      render(a.cookie),
      render(b.cookie),
      render(),
    ])
    expect(first.html).toContain('>' + a.uid + '</div>')
    expect(first.html).not.toContain(b.uid)
    expect(second.html).toContain('>' + b.uid + '</div>')
    expect(second.html).not.toContain(a.uid)
    expect(first.cache).toContain('no-store')
    expect(second.cache).toContain('no-store')
    expect(guest.html).toContain('>anon</div>')
    expect(guest.html).not.toContain(a.uid)
    expect(guest.html).not.toContain(b.uid)
  })

  it.each(['disabled', 'deleted', 'revoked'])(
    'rejects an existing session after the account is %s',
    async (action) => {
      const { uid, cookie } = await createSession()
      expect((await render(cookie)).html).toContain('>' + uid + '</div>')
      expect(process.env.FIREBASE_AUTH_EMULATOR_HOST).toBe('127.0.0.1:9099')
      const auth = getAuth(admin)
      if (action === 'disabled') await auth.updateUser(uid, { disabled: true })
      if (action === 'deleted') await auth.deleteUser(uid)
      if (action === 'revoked') {
        // Firebase's auth_time and revocation timestamps use whole seconds.
        await new Promise((resolve) => setTimeout(resolve, 1050))
        await auth.revokeRefreshTokens(uid)
      }
      const guest = await render(cookie)
      expect(guest.html).toContain('>anon</div>')
      expect(guest.html).not.toContain(uid)
    }
  )

  async function newLocalPage(browser: Browser) {
    const page = await browser.newPage()
    page.setDefaultTimeout(8000)
    await page.route('**/*', (route) => {
      const { origin } = new URL(route.request().url())
      return origin === new URL(url('/')).origin ||
        origin === 'http://127.0.0.1:9099'
        ? route.continue()
        : route.abort()
    })
    return page
  }

  it('shares the app Auth instance with a layer that has its own VueFire copy', async () => {
    expect(await $fetch<string>('/')).toMatch(
      /data-layer-auth-server[^>]*>shared</
    )
    const browser = await chromium.launch({ channel: 'chrome' })
    try {
      const page = await newLocalPage(browser)
      const errors: string[] = []
      page.on('pageerror', (error) => errors.push(error.toString()))
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text())
      })
      await page.goto(url('/'))
      const result = page.locator('[data-layer-auth]')
      await result.waitFor().catch(() => {
        throw new Error(
          'The layer did not mount its Auth check: ' + JSON.stringify(errors)
        )
      })
      expect(await result.textContent(), JSON.stringify(errors)).toBe('shared')
    } finally {
      await browser.close()
    }
  }, 30000)

  it.each([
    'sign-in',
    'sign-in with a failed cookie refresh',
    'logout',
    'logout while signed out',
  ])(
    'blocks a delayed sign-in after a newer %s (#1670)',
    async (action) => {
      const browser = await chromium.launch({ channel: 'chrome' })
      const resume = Promise.withResolvers<undefined>()
      try {
        const page = await newLocalPage(browser)
        const session = url('/api/__session')
        await Promise.all([page.waitForResponse(session), page.goto(url('/'))])
        // Hold only the first forced refresh, before the session POST.
        const refresh = 'http://127.0.0.1:9099/securetoken.googleapis.com/**'
        await page.route(
          refresh,
          async (route) => {
            await resume.promise
            await route.continue()
          },
          { times: 1 }
        )
        await Promise.all([
          page.waitForRequest(refresh),
          page.getByRole('button', { name: 'Start attempt' }).click(),
        ])
        const identity = page.locator('[data-uid]')
        if (action !== 'logout while signed out') {
          const signIn = page.getByRole('button', { name: 'Sign in' })
          if (action === 'sign-in with a failed cookie refresh') {
            // The blocking POST succeeds. All subsequent refreshes fail.
            await page.route(session, (route) => route.fulfill({ status: 500 }))
            await page.route(session, (route) => route.continue(), { times: 1 })
            await Promise.all([
              page.waitForResponse(
                (res) => res.url() === session && res.status() === 500
              ),
              signIn.click(),
            ])
          } else {
            await signIn.click()
          }
          await expect.poll(() => identity.textContent()).not.toBe('anon')
        }
        if (action.startsWith('logout')) {
          await page.getByRole('button', { name: 'Sign out' }).click()
          await page.locator('[data-logged-out]').waitFor({ state: 'attached' })
          expect(await identity.textContent()).toBe('anon')
        }
        const expected = await identity.textContent()
        resume.resolve(undefined)
        const attempt = page.locator('[data-attempt]')
        await expect.poll(() => attempt.textContent()).not.toBe('')
        expect(await attempt.textContent()).toBe('auth/login-blocked')
        expect(await identity.textContent()).toBe(expected)
        // The request context shares the browser's HTTP-only cookie.
        const response = await page.request.get(url('/'))
        expect(await response.text()).toContain('>' + expected + '</div>')
      } finally {
        resume.resolve(undefined)
        await browser.close()
      }
    },
    30000
  )

  it('hydrates an anonymous user and clears the browser and SSR session on logout', async () => {
    const browser = await chromium.launch({ channel: 'chrome' })
    try {
      const page = await newLocalPage(browser)
      const errors: string[] = []
      // Only used to explain failures. Blocked requests also log errors.
      const consoleErrors: string[] = []
      page.on('pageerror', (error) => errors.push(error.toString()))
      page.on('console', (message) => {
        if (/hydration.*mismatch/i.test(message.text()))
          errors.push('hydration mismatch')
        if (message.type() === 'error') consoleErrors.push(message.text())
      })
      const session = (status: number) =>
        page.waitForResponse(
          (response) =>
            response.url() === url('/api/__session') &&
            response.status() === status
        )
      const sessionCookie = async () =>
        (await page.context().cookies()).find(
          (cookie) => cookie.name === '__session'
        )
      const signIn = page.getByRole('button', { name: 'Sign in' })
      const signOut = page.getByRole('button', { name: 'Sign out' })
      const identity = page.locator('[data-uid]')
      const anonymous = page.locator('[data-anonymous]')
      await Promise.all([session(204), page.goto(url('/'))])
      // Verify that hydration restored the Timestamp prototype. Without it, toMillis() throws and the element never
      // renders, so fail quickly with the page's errors instead of waiting for the test timeout.
      const timestamp = page.locator('[data-timestamp]')
      await timestamp.waitFor({ timeout: 10_000 }).catch(() => {
        throw new Error(
          'The hydrated Timestamp did not render: ' +
            JSON.stringify([...errors, ...consoleErrors])
        )
      })
      expect(await timestamp.textContent()).toBe('1234')
      expect(await page.locator('[data-databases]').textContent()).toBe(
        'client:archive,archive,reports,(default)'
      )
      // getRedirectResult() needs a working browser resolver even with no pending sign-in.
      await page
        .locator('[data-no-redirect]')
        .waitFor({ state: 'attached', timeout: 10_000 })
        .catch(() => {
          throw new Error(
            'getRedirectResult() did not resolve to null: ' +
              JSON.stringify([...errors, ...consoleErrors])
          )
        })
      await Promise.all([session(201), signIn.click()])
      await expect.poll(() => identity.textContent()).not.toBe('anon')
      const uid = await identity.textContent()
      expect(uid).toBeTruthy()
      expect(await sessionCookie()).toMatchObject({
        httpOnly: true,
        secure: true,
      })

      const [response] = await Promise.all([page.reload(), session(201)])
      const html = await response!.text()
      expect(html).toContain('>' + uid + '</div>')
      expect(html).toMatch(/data-anonymous[^>]*>true</)
      expect(html).not.toMatch(/stsTokenManager|refreshToken/)
      await signOut.waitFor()
      expect(await identity.textContent()).toBe(uid)
      expect(await anonymous.textContent()).toBe('true')
      await Promise.all([session(204), signOut.click()])
      await expect.poll(() => identity.textContent()).toBe('anon')
      expect(await sessionCookie()).toBeUndefined()
      const guest = await page.reload()
      expect(await guest!.text()).not.toContain(uid!)
      await signIn.waitFor()
      expect(await identity.textContent()).toBe('anon')
      expect(await anonymous.textContent()).toBe('signed out')
      expect(errors).toEqual([])
    } finally {
      await browser.close()
    }
  }, 30000)

  it('mints a session from the Auth emulator and clears it on rejection and logout', async () => {
    const { idToken, post } = await createSession()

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
