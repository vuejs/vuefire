import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { setup, startServer, url } from '@nuxt/test-utils/e2e'
import { chromium } from 'playwright-core'
import { describe, expect, it } from 'vitest'

describe('getCurrentUser in global middleware (#1625)', async () => {
  const rootDir = join(import.meta.dirname, 'fixtures/auth-middleware')
  const buildDir = join(rootDir, '.nuxt', 'test', randomUUID())
  await setup({
    rootDir,
    buildDir,
    dev: true,
    browser: false,
    // Only the two dev servers should share this cache, not the setup build.
    env: { VUEFIRE_TEST_VITE_CACHE: join(buildDir, 'vite') },
  })

  it('finishes client navigation with cold and warm Vite caches', async () => {
    const browser = await chromium.launch({ channel: 'chrome' })
    try {
      for (const cache of ['cold', 'warm']) {
        if (cache === 'warm') await startServer()
        const page = await browser.newPage()
        const origin = new URL(url('/')).origin
        const documents: string[] = []
        await page.route('**/*', (route) => {
          const request = route.request()
          const target = new URL(request.url())
          if (target.origin !== origin) return route.abort()
          if (
            request.isNavigationRequest() &&
            request.frame() === page.mainFrame()
          )
            documents.push(target.pathname)
          return route.continue()
        })
        await page.goto(url('/'))
        await page
          .getByRole('link', { name: 'Login' })
          .click({ timeout: 15000 })
        expect(
          await page
            .locator('[data-auth-status]')
            .textContent({ timeout: 15000 }),
          cache
        ).toBe('signed out')
        expect(documents, cache).toEqual(['/'])
        await page.close()
      }
    } finally {
      await browser.close()
    }
  }, 180000)
})
