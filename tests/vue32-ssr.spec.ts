import { expect, it, vi } from 'vitest'
import { createApp } from 'vue'
import { useIsSSR } from '../src/shared'

// Vue 3.2 allocates a local symbol instead of using Symbol.for('v-scx').
const ssrContextKey = vi.hoisted(() => Symbol('ssrContext'))
vi.mock('vue-demi', async (original) => {
  const demi = await original<typeof import('vue-demi')>()
  return {
    ...demi,
    ssrContextKey,
  }
})

it('reads the SSR flag from the installing Vue 3.2 app outside setup', () => {
  const app = createApp({})
  Reflect.deleteProperty(app, 'runWithContext')
  expect(useIsSSR(app)).toBe(false)
  app.provide(ssrContextKey, {})
  expect(useIsSSR(app)).toBe(true)
})
