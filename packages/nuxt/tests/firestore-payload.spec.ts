import { fileURLToPath } from 'node:url'
import { setup, url } from '@nuxt/test-utils/e2e'
import { chromium } from 'playwright-core'
import { describe, expect, it } from 'vitest'

describe('firestorePayload disabled', async () => {
  const clientModules = new Set<string>()
  await setup({
    rootDir: fileURLToPath(new URL('./fixtures/auth-only', import.meta.url)),
    browser: false,
    nuxtConfig: {
      hooks: {
        'vite:extendConfig'(config, { isClient }) {
          if (!isClient) return
          if (!config.plugins) throw new Error('Expected Vite client plugins')
          config.plugins.push({
            name: 'test-client-modules',
            generateBundle(_, bundle) {
              for (const chunk of Object.values(bundle)) {
                if (chunk.type !== 'chunk') continue
                for (const id of Object.keys(chunk.modules)) {
                  clientModules.add(id.replaceAll('\\', '/'))
                }
              }
            },
          })
        },
      },
    },
  })

  it('bundles Auth without Firestore in the client build', () => {
    const modules = [...clientModules]
    expect(modules).toContainEqual(expect.stringContaining('/@firebase/auth/'))
    expect(
      modules.filter((id) => id.includes('/@firebase/firestore/'))
    ).toEqual([])
  })

  it('hydrates a non-enumerable document ID without Firestore', async () => {
    const browser = await chromium.launch({ channel: 'chrome' })
    try {
      const page = await browser.newPage()
      const origin = new URL(url('/')).origin
      await page.route('**/*', (route) =>
        new URL(route.request().url()).origin === origin
          ? route.continue()
          : route.abort()
      )
      await page.goto(url('/'))
      expect(
        await page.locator('[data-document-id]').textContent({ timeout: 8000 })
      ).toBe('from-server')
    } finally {
      await browser.close()
    }
  }, 30000)
})
