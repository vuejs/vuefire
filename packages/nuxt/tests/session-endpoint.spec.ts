import { hash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { setup, url } from '@nuxt/test-utils/e2e'
import { deleteApp, initializeApp } from 'firebase/app'
import {
  connectAuthEmulator,
  getAuth,
  signInWithCustomToken,
} from 'firebase/auth'
import {
  deleteApp as deleteAdminApp,
  initializeApp as initializeAdminApp,
} from 'firebase-admin/app'
import { getAuth as getAdminAuth } from 'firebase-admin/auth'
import { chromium } from 'playwright-core'
import { afterAll, describe, expect, it, onTestFinished, vi } from 'vitest'

describe('custom session endpoint', async () => {
  // Emulator discovery also runs when test-utils builds the fixture.
  vi.stubEnv('VUEFIRE_EMULATORS', 'true')
  vi.stubEnv('GOOGLE_APPLICATION_CREDENTIALS', undefined)
  vi.stubEnv('FIREBASE_PRIVATE_KEY', undefined)
  vi.stubEnv('FIREBASE_AUTH_EMULATOR_HOST', '127.0.0.1:9099')
  afterAll(() => vi.unstubAllEnvs())

  await setup({
    rootDir: fileURLToPath(
      new URL('./fixtures/session-endpoint', import.meta.url)
    ),
    browser: false,
    env: {
      NUXT_PUBLIC_VUEFIRE_CONFIG_PROJECT_ID: 'demo-vuefire',
      NUXT_VUEFIRE_AUTH_SESSION_COOKIE_PATH: '/account',
      VUEFIRE_EMULATORS: 'true',
      GOOGLE_APPLICATION_CREDENTIALS: '',
      FIREBASE_PRIVATE_KEY: '',
      FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
      FIREBASE_CONFIG: JSON.stringify({ projectId: 'demo-vuefire' }),
    },
  })

  it('accepts only the configured tenant for shared and distinct UIDs', async () => {
    const sharedUid = crypto.randomUUID()
    const projectId = 'demo-vuefire'
    const admin = initializeAdminApp({ projectId }, 'nuxt-tenants')
    onTestFinished(() => deleteAdminApp(admin))
    const project = getAdminAuth(admin)
    for (const tenantId of ['tenant-a', 'tenant-b', null, 'tenant-c']) {
      // The Admin SDK can report user-not-found before checking the tenant.
      const uid = tenantId === 'tenant-c' ? crypto.randomUUID() : sharedUid
      const issuer = tenantId
        ? project.tenantManager().authForTenant(tenantId)
        : project
      await issuer.createUser({ uid })
      onTestFinished(() => issuer.deleteUser(uid))
      const app = initializeApp(
        { apiKey: 'demo-key', projectId },
        'nuxt-' + tenantId
      )
      onTestFinished(() => deleteApp(app))
      const auth = getAuth(app)
      connectAuthEmulator(auth, 'http://127.0.0.1:9099', {
        disableWarnings: true,
      })
      auth.tenantId = tenantId
      const { user } = await signInWithCustomToken(
        auth,
        await issuer.createCustomToken(uid)
      )
      const token = await user.getIdToken()
      const response = await fetch(url('/login/'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token, tenantId }),
      })
      const accepted = tenantId === 'tenant-a'
      expect(response.status).toBe(accepted ? 201 : 401)
      expect(response.headers.has('set-cookie')).toBe(accepted)
      const cookie = await issuer.createSessionCookie(token, {
        expiresIn: 3600_000,
      })
      const page = await fetch(url('/account'), {
        headers: { cookie: '__session=' + cookie },
      })
      expect(page.status).toBe(200)
      const html = await page.text()
      if (accepted) {
        expect(html).toContain('>' + uid + '</div>')
        expect(html).toContain('>tenant-a</div>')
        const sessionHash = hash('sha256', cookie)
        expect(html).toContain(sessionHash)
        expect(html).not.toContain(cookie)
        const clear = (body: object) =>
          fetch(url('/account/_vuefire/clear-session'), {
            method: 'POST',
            headers: {
              cookie: '__session=' + cookie,
              'content-type': 'application/json',
              'x-vuefire-clear-session': '1',
            },
            body: JSON.stringify(body),
          })
        for (const body of [{}, { token, sessionToClear: sessionHash }]) {
          const invalid = await clear(body)
          expect(invalid.status).toBe(400)
          expect(invalid.headers.has('set-cookie')).toBe(false)
        }
        const replaced = await clear({ sessionToClear: 'replaced' })
        expect(replaced.status).toBe(204)
        expect(replaced.headers.has('set-cookie')).toBe(false)
        const stale = await clear({ sessionToClear: sessionHash })
        expect(stale.status).toBe(204)
        expect(stale.headers.get('set-cookie')).toContain('Max-Age=0')
        expect(stale.headers.get('set-cookie')).toContain('Path=/account')
      } else {
        expect(html).toContain('>anon</div>')
        expect(html).not.toContain(uid)
      }
    }
  })

  it('preserves a shared session until explicit sign-out after a tenant change', async () => {
    const projectId = 'demo-vuefire'
    const admin = initializeAdminApp({ projectId }, 'nuxt-rollback')
    onTestFinished(() => deleteAdminApp(admin))
    const app = initializeApp({ apiKey: 'demo-key', projectId }, 'rollback')
    onTestFinished(() => deleteApp(app))
    const auth = getAuth(app)
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', {
      disableWarnings: true,
    })

    const issuer = getAdminAuth(admin).tenantManager().authForTenant('tenant-b')
    const oldUid = crypto.randomUUID()
    auth.tenantId = 'tenant-b'
    const { user: old } = await signInWithCustomToken(
      auth,
      await issuer.createCustomToken(oldUid)
    )
    onTestFinished(() => issuer.deleteUser(oldUid))
    const browser = await chromium.launch({ channel: 'chrome' })
    onTestFinished(() => browser.close())
    const page = await browser.newPage()
    page.setDefaultTimeout(8000)
    // Restore the previous deployment's user before the module initializes.
    await page.addInitScript((value) => {
      localStorage.setItem('firebase:authUser:demo-key:[DEFAULT]', value)
    }, JSON.stringify(old.toJSON()))
    const initial = await page.goto(url('/account'))
    expect(initial?.status()).toBe(200)
    await expect
      .poll(() => page.locator('[data-restored]').textContent())
      .toBe('tenant-b')

    const other = getAdminAuth(admin).tenantManager().authForTenant('tenant-a')
    const otherUid = crypto.randomUUID()
    auth.tenantId = 'tenant-a'
    const { user } = await signInWithCustomToken(
      auth,
      await other.createCustomToken(otherUid)
    )
    onTestFinished(() => other.deleteUser(otherUid))
    const response = await page.request.post(url('/login/'), {
      data: { token: await user.getIdToken() },
    })
    expect(response.status()).toBe(201)
    const posts: string[] = []
    page.on('request', (request) => {
      if (request.url() === url('/login/') && request.method() === 'POST')
        posts.push(request.url())
    })
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect
      .poll(() => page.locator('[data-error]').textContent())
      .toBe('auth/login-blocked')
    const ssr = await page.request.get(url('/account'))
    expect(await ssr.text()).toContain('>' + otherUid + '</div>')
    expect(posts).toEqual([])

    await Promise.all([
      page.waitForResponse(
        (response) =>
          response.url() === url('/login/') && response.status() === 204
      ),
      page.getByRole('button', { name: 'Sign out' }).click(),
    ])
    await expect.poll(() => page.locator('[data-error]').count()).toBe(0)
    await page.getByRole('button', { name: 'Sign in' }).click()
    const identity = page.locator('[data-uid]')
    await expect.poll(() => identity.textContent()).not.toBe('anon')
    const uid = await identity.textContent()
    const immediate = await page.request.get(url('/account'))
    expect(await immediate.text()).toContain('>' + uid + '</div>')
  }, 30000)

  it('recognizes the redirect marker written by the installed Firebase browser SDK', async () => {
    const browser = await chromium.launch({ channel: 'chrome' })
    onTestFinished(() => browser.close())
    const page = await browser.newPage()
    // Stop at the emulator's redirect handler, before the SDK consumes its marker.
    const handler = '**/emulator/auth/handler?*'
    await page.route(handler, (route) => route.fulfill({ status: 204 }))
    await page.goto(url('/account'))
    await Promise.all([
      page.waitForResponse(handler, { timeout: 8000 }),
      page.getByRole('button', { name: 'Redirect' }).click(),
    ])
    expect(
      await page.evaluate(() =>
        sessionStorage.getItem('firebase:pendingRedirect:demo-key:[DEFAULT]')
      )
    ).toBe('"true"')
  }, 20000)

  it('serves the page on GET and uses POST for sign-in and sign-out', async () => {
    const initial = await fetch(url('/login'))
    expect(initial.status).toBe(200)
    expect(await initial.text()).toContain('data-uid')

    const browser = await chromium.launch({ channel: 'chrome' })
    try {
      const page = await browser.newPage()
      page.setDefaultTimeout(8000)
      const endpoint = url('/login/')
      const session = (status: number) =>
        page.waitForResponse(
          (response) =>
            response.url() === endpoint &&
            response.request().method() === 'POST' &&
            response.status() === status
        )
      const [response] = await Promise.all([
        page.goto(url('/account')),
        session(204),
      ])
      expect(response?.status()).toBe(200)
      expect(await response?.text()).toContain('data-uid')
      const identity = page.locator('[data-uid]')
      await Promise.all([
        session(201),
        page.getByRole('button', { name: 'Sign in' }).click(),
      ])
      await expect.poll(() => identity.textContent()).not.toBe('anon')
      const uid = await identity.textContent()
      expect(uid).toBeTruthy()
      expect(await page.locator('[data-tenant]').textContent()).toBe('tenant-a')
      expect(
        (await page.context().cookies()).some((c) => c.name === '__session')
      ).toBe(true)

      const [reload] = await Promise.all([page.reload(), session(201)])
      expect(reload?.status()).toBe(200)
      expect(await reload?.text()).toContain('>' + uid + '</div>')
      expect(await reload?.text()).toContain('>tenant-a</div>')

      // An open tab can outlive the server route during a rollback.
      await page.route(endpoint, (route) =>
        route.request().method() === 'POST'
          ? route.fulfill({
              status: 200,
              contentType: 'text/html',
              body: '<html></html>',
            })
          : route.continue()
      )
      await page.getByRole('button', { name: 'Sign out' }).click()
      expect(await page.locator('[data-error]').textContent()).toBe(
        'auth/login-blocked'
      )
      expect(await identity.textContent()).toBe(uid)
      expect(
        (await page.context().cookies()).some((c) => c.name === '__session')
      ).toBe(true)
      await page.unroute(endpoint)

      await Promise.all([
        session(204),
        page.getByRole('button', { name: 'Sign out' }).click(),
      ])
      await expect.poll(() => identity.textContent()).toBe('anon')
      expect(
        (await page.context().cookies()).some((c) => c.name === '__session')
      ).toBe(false)
      const guest = await page.reload()
      expect(guest?.status()).toBe(200)
      const guestHtml = await guest?.text()
      expect(guestHtml).toContain('>anon</div>')
      expect(guestHtml).not.toContain(uid!)
    } finally {
      await browser.close()
    }
  }, 30000)
})
