import { expect, it, vi } from 'vitest'
import { useIsSSR } from '../src/shared'

// Vue 2.7 exposes the server flag on the component proxy through vue-demi.
const getCurrentInstance = vi.hoisted(() => vi.fn())
vi.mock('vue-demi', async (original) => ({
  ...(await original<typeof import('vue-demi')>()),
  isVue2: true,
  isVue3: false,
  getCurrentInstance,
}))

it.each([true, false])('reads the Vue 2 $isServer flag (%s)', (isServer) => {
  getCurrentInstance.mockReturnValueOnce({ proxy: { $isServer: isServer } })
  expect(useIsSSR()).toBe(isServer)
})

it('returns false outside a Vue 2 component', () => {
  getCurrentInstance.mockReturnValueOnce(null)
  expect(useIsSSR()).toBe(false)
})
